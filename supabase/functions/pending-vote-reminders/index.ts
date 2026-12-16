/**
 * PROJETO: Heart Club
 * ARQUIVO: supabase/functions/pending-vote-reminders/index.ts
 * DESCRIÇÃO: Lembrete ÚNICO (24h depois) para quem tocou em "Enviar link" e não abriu o e-mail:
 *            "Seu voto no <CLUBE> está esperando. Toque para confirmar". Chamada a cada hora pelo agendador (pg_cron).
 *            Nunca repete (a reserva é feita no banco antes do envio) e nunca avisa quem já votou.
 *            Os votos pendentes NÃO contam em ranking nenhum: ficam na tabela votos_pendentes.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { DEFAULT_FROM, DEFAULT_REPLY_TO, SITE_URL, pendingVoteReminderEmail, reminderSubject } from '../_shared/email/layout.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const SITE_ORIGIN = SITE_URL
const REMINDER_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000 // o link do lembrete vale por 7 dias

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  try {
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)

    const body = await req.json().catch(() => ({}))
    // "dry_run" NUNCA envia nada (vale para qualquer chamador). Os detalhes (e-mails) só aparecem para quem prova
    // ter a chave de serviço; o agendador e qualquer outra chamada recebem apenas contagens.
    const trusted = !!SERVICE_ROLE_KEY && req.headers.get('authorization') === `Bearer ${SERVICE_ROLE_KEY}`
    const dryRun = body?.dry_run === true

    const { data: due, error: dueError } = await supabase.rpc('pending_votes_due', { p_limit: 50 })
    if (dueError) throw new Error(`pending_votes_due: ${dueError.message}`)

    const rows = (due ?? []) as { id: string; email: string; clube_nome: string; pv: string | null }[]
    const preview = rows.map((r) => ({ id: r.id, email: r.email, club: r.clube_nome, subject: reminderSubject(r.clube_nome) }))
    if (dryRun) return json(trusted ? { dry_run: true, due: rows.length, preview } : { dry_run: true, due: rows.length })

    let sent = 0
    let failed = 0
    for (const row of rows) {
      // reserva ANTES de enviar: garante um único lembrete mesmo se a rotina rodar duas vezes ao mesmo tempo
      const { data: claimed, error: claimError } = await supabase.rpc('claim_pending_reminder', { p_id: row.id })
      if (claimError || claimed !== true) continue

      try {
        const token = crypto.randomUUID()
        const { error: tokenError } = await supabase
          .from('auth_tokens')
          .insert([{ email: row.email, token, expires_at: new Date(Date.now() + REMINDER_TOKEN_TTL_MS).toISOString() }])
        if (tokenError) throw new Error(`token: ${tokenError.message}`)

        const pv = row.pv && /^[A-Za-z0-9_-]+$/.test(row.pv) && row.pv.length <= 1800 ? `&pv=${row.pv}` : ''
        const accessUrl = `${SITE_ORIGIN}/voting?token=${token}${pv}`

        // Cancelar: link no rodapé (abre a página do site) e cabeçalho que o Gmail usa no botão "Cancelar inscrição".
        const { html, text } = pendingVoteReminderEmail(row.clube_nome, accessUrl, `${SITE_ORIGIN}/descadastrar?p=${row.id}`)
        const oneClickUrl = `${SUPABASE_URL}/functions/v1/email-unsubscribe?p=${row.id}`
        const emailRes = await fetch('https://api.resend.com/emails', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${RESEND_API_KEY}` },
          body: JSON.stringify({
            from: Deno.env.get('EMAIL_FROM') || DEFAULT_FROM,
            reply_to: Deno.env.get('EMAIL_REPLY_TO') || DEFAULT_REPLY_TO,
            to: [row.email],
            subject: reminderSubject(row.clube_nome),
            html,
            text,
            headers: { 'List-Unsubscribe': `<${oneClickUrl}>`, 'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click' },
            tags: [{ name: 'tipo', value: 'lembrete_voto' }],
          }),
        })
        if (!emailRes.ok) throw new Error(`resend: ${emailRes.status} ${await emailRes.text()}`)
        sent++
      } catch (err) {
        failed++
        console.error('[pending-vote-reminders] envio falhou, devolvendo a reserva', err)
        await supabase.rpc('release_pending_reminder', { p_id: row.id })
      }
    }

    return json({ due: rows.length, sent, failed })
  } catch (err) {
    console.error('[pending-vote-reminders] erro', err)
    return json({ error: 'temporary_error' }, 500)
  }
})
