-- "Não quero mais receber lembretes": guarda só o e-mail de quem pediu para parar e tira essa pessoa da fila de lembretes.
-- Só o servidor (service role) lê e escreve. O link de acesso (que a própria pessoa pede) não é afetado.
CREATE TABLE IF NOT EXISTS public.email_optout (
  email text PRIMARY KEY,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.email_optout ENABLE ROW LEVEL SECURITY; -- sem política: ninguém de fora acessa
REVOKE ALL ON TABLE public.email_optout FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.email_optout_by_pending(p_id uuid)
RETURNS void
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  INSERT INTO public.email_optout (email)
  SELECT lower(p.email) FROM public.votos_pendentes p WHERE p.id = p_id
  ON CONFLICT (email) DO NOTHING;
$$;
REVOKE ALL ON FUNCTION public.email_optout_by_pending(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_optout_by_pending(uuid) TO service_role;

-- Igual à regra de sempre, mais uma condição: quem pediu para parar não entra na fila.
CREATE OR REPLACE FUNCTION public.pending_votes_due(p_limit int DEFAULT 50)
RETURNS TABLE (id uuid, email text, clube_nome text, pv text)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  UPDATE public.votos_pendentes p
     SET confirmed_at = now()
   WHERE p.confirmed_at IS NULL AND public.hc_email_has_vote(p.email);

  DELETE FROM public.votos_pendentes p WHERE p.created_at < now() - interval '30 days';

  RETURN QUERY
  SELECT p.id, p.email, p.clube_nome, p.pv
    FROM public.votos_pendentes p
   WHERE p.reminder_sent_at IS NULL
     AND p.confirmed_at IS NULL
     AND p.created_at <= now() - interval '24 hours'
     AND p.created_at > now() - interval '7 days'
     AND NOT EXISTS (SELECT 1 FROM public.email_optout o WHERE o.email = lower(p.email))
   ORDER BY p.created_at
   LIMIT greatest(1, least(coalesce(p_limit, 50), 200));
END;
$$;
REVOKE ALL ON FUNCTION public.pending_votes_due(int) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.pending_votes_due(int) TO service_role;
NOTIFY pgrst, 'reload schema';
