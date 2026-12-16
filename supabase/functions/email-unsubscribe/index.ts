/**
 * PROJETO: Heart Club
 * ARQUIVO: supabase/functions/email-unsubscribe/index.ts
 * DESCRIÇÃO: "Não quero mais receber lembretes". Recebe o código do lembrete (p), que só quem recebeu o e-mail tem,
 *            e põe o e-mail na lista de quem não recebe mais. Só grava por POST (antivírus que "abre" links não cancela
 *            ninguém). O Gmail chama direto pelo cabeçalho List-Unsubscribe-Post; o site chama pelo botão da página.
 */

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { SITE_URL } from '../_shared/email/layout.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })

  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } })

  try {
    // No botão do Gmail o código vem no endereço; no botão do site, no corpo.
    let p = new URL(req.url).searchParams.get('p') ?? ''
    if (!p && req.method === 'POST') p = String((await req.json().catch(() => ({})))?.p ?? '')
    if (!UUID.test(p)) return json({ error: 'invalid' }, 400)

    if (req.method !== 'POST') {
      return new Response(null, { status: 303, headers: { ...corsHeaders, Location: `${SITE_URL}/descadastrar?p=${p}` } })
    }

    const supabase = createClient(Deno.env.get('SUPABASE_URL') ?? '', Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '')
    const { error } = await supabase.rpc('email_optout_by_pending', { p_id: p })
    if (error) throw new Error(error.message)
    return json({ success: true })
  } catch (err) {
    console.error('[email-unsubscribe] erro', err)
    return json({ error: 'temporary_error' }, 500)
  }
})
