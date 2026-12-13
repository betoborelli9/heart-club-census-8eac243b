/**
 * PROJETO: Heart Club
 * ARQUIVO: supabase/functions/heart-club-auth/index.ts
 * DESCRIÇÃO: Envia o link de acesso por e-mail (visual único em _shared/email/layout.ts).
 * Remetente: variável EMAIL_FROM (padrão admin@heartclubapp.com até o domínio votenoseutime.com.br ser verificado).
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { DEFAULT_FROM, DEFAULT_REPLY_TO, MAGIC_LINK_SUBJECT, SITE_URL, magicLinkEmail } from '../_shared/email/layout.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const resolveRedirectOrigin = (origin?: string) => {
  // Padrão: o endereço oficial (www), sem pulo de redirecionamento no link do e-mail.
  const fallback = SITE_URL
  if (!origin) return fallback
  try {
    const url = new URL(origin)
    const isLovablePreview = url.hostname.endsWith('.lovableproject.com') || url.hostname.endsWith('.lovable.app')
    const isHeartClubDomain = url.hostname === 'heartclubapp.com' || url.hostname === 'www.heartclubapp.com'
    const isVoteDomain =
      url.hostname === 'votenoseutime.com.br' || url.hostname === 'www.votenoseutime.com.br' ||
      url.hostname === 'votenoseuclube.com.br' || url.hostname === 'www.votenoseuclube.com.br'
    if (url.protocol === 'https:' && (isLovablePreview || isHeartClubDomain || isVoteDomain)) {
      // votenoseutime sem www redireciona para o www: o link já sai no endereço final
      return url.hostname === 'votenoseutime.com.br' ? SITE_URL : url.origin
    }
    // Teste local (o link do e-mail volta para a máquina de quem pediu)
    if (url.protocol === 'http:' && (url.hostname === 'localhost' || url.hostname === '127.0.0.1')) return url.origin
  } catch {
    return fallback
  }
  return fallback
}

/** "&pv=<texto>" só se o texto for curto e feito só de letras/números/_/- (base64 seguro para URL); senão, nada. */
const safePendingVoteParam = (value: unknown) =>
  typeof value === 'string' && value.length > 0 && value.length <= 1800 && /^[A-Za-z0-9_-]+$/.test(value)
    ? `&pv=${value}`
    : ''

/** Nome do clube escolhido, lido do mesmo texto curto (?pv=) que viaja no link. Qualquer coisa estranha → null. */
const clubNameFromPendingVote = (value: unknown): string | null => {
  if (typeof value !== 'string' || value.length === 0 || value.length > 1800 || !/^[A-Za-z0-9_-]+$/.test(value)) return null
  try {
    const b64 = value.replace(/-/g, '+').replace(/_/g, '/')
    const bytes = Uint8Array.from(atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4)), (c) => c.charCodeAt(0))
    const name = JSON.parse(new TextDecoder().decode(bytes))?.c?.n
    return typeof name === 'string' && name.trim() && name.trim().length <= 100 ? name.trim() : null
  } catch {
    return null
  }
}

const isValidEmail =(email: unknown): email is string => {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) && email.length <= 254
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const RESEND_API_KEY = Deno.env.get('RESEND_API_KEY')
    const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? ''
    const SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''

    const { email, redirectOrigin, pendingVote } = await req.json()
    if (!isValidEmail(email)) {
      return new Response(JSON.stringify({ error: 'email_invalid' }), {
        status: 400,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      })
    }

    const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY)
    const normalizedEmail = email.trim().toLowerCase()

    const token = crypto.randomUUID()
    // A escolha do time (clube + simpatias) precisa chegar mesmo se o link abrir em outro navegador (ex.: Chrome,
    // fora do Instagram). Ela fica guardada no banco junto do token (coluna pv) e o link leva SÓ o token: link curto
    // pesa menos no filtro de spam. Se a coluna não existir (ou a gravação falhar), cai no jeito antigo (?pv= no link).
    const origin = resolveRedirectOrigin(redirectOrigin)
    const pvParam = safePendingVoteParam(pendingVote)
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString()

    let accessUrl = `${origin}/voting?token=${token}`
    let { error: dbError } = await supabase
      .from('auth_tokens')
      .insert([{ email: normalizedEmail, token, expires_at: expiresAt, pv: pvParam ? pendingVote : null }])

    if (dbError && !dbError.message?.includes('magic_link_rate_limited') && pvParam) {
      console.error('[heart-club-auth] não gravou a escolha no banco, usando link longo', dbError.message)
      accessUrl = `${origin}/voting?token=${token}${pvParam}`
      const retry = await supabase
        .from('auth_tokens')
        .insert([{ email: normalizedEmail, token, expires_at: expiresAt }])
      dbError = retry.error
    }

    if (dbError) {
      // Limite anti-abuso do banco (trigger auth_tokens_magic_link_limit):
      // devolve 429 com código próprio para a tela avisar em vez de erro genérico.
      if (dbError.message?.includes('magic_link_rate_limited')) {
        return new Response(JSON.stringify({ error: 'magic_link_rate_limited' }), {
          status: 429,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' }
        })
      }
      throw new Error(`Erro Banco: ${dbError.message}`)
    }

    // VOTO PENDENTE: no toque em "Enviar link" já guardamos e-mail + clube escolhido (mesmo que ele nunca abra o e-mail).
    // Não é voto: fica em tabela à parte, fora de qualquer ranking, e serve só para UM lembrete 24h depois.
    // Só grava quando há um clube escolhido; se falhar, o envio do link NÃO é afetado.
    const pendingClub = clubNameFromPendingVote(pendingVote)
    if (pendingClub) {
      try {
        const { error: pendingError } = await supabase.rpc('register_pending_vote', {
          p_email: normalizedEmail,
          p_club: pendingClub,
          p_pv: safePendingVoteParam(pendingVote) ? pendingVote : null,
        })
        if (pendingError) console.error('[heart-club-auth] voto pendente não gravado', pendingError.message)
      } catch (pendingErr) {
        console.error('[heart-club-auth] voto pendente falhou', pendingErr)
      }
    }

    // --- DISPARO (visual único dos e-mails: _shared/email/layout.ts) ---
    const { html, text } = magicLinkEmail(accessUrl, 15)
    const emailRes = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${RESEND_API_KEY}`
      },
      body: JSON.stringify({
        from: Deno.env.get('EMAIL_FROM') || DEFAULT_FROM,
        reply_to: Deno.env.get('EMAIL_REPLY_TO') || DEFAULT_REPLY_TO,
        to: [normalizedEmail],
        subject: MAGIC_LINK_SUBJECT,
        html,
        text,
        tags: [{ name: 'tipo', value: 'link_de_acesso' }],
      })
    })

    if (!emailRes.ok) {
      console.error('[heart-club-auth] email provider failed', await emailRes.text())
      throw new Error('email_delivery_failed')
    }

    return new Response(JSON.stringify({ success: true }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })

  } catch (err) {
    console.error('[heart-club-auth] erro', err)
    const message = err instanceof Error && err.message === 'email_delivery_failed'
      ? 'email_delivery_failed'
      : 'temporary_auth_error'
    return new Response(JSON.stringify({ error: message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' }
    })
  }
})
