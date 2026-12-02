-- ENTRADA: e-mail digitado na caixa "Seu e-mail" (ao sair do campo) fica guardado junto com o time escolhido, mesmo que a pessoa
-- desista. Usa o MESMO sistema de lembrete que já existe (votos_pendentes): UM único e-mail 24 h depois, só para quem ainda não
-- votou, e a linha some em 30 dias. Não é voto e nunca entra em ranking, mapa ou contagem.
-- Trava: e-mail de formato válido, no máximo 120 novos por hora no site todo, e o e-mail master do dono nunca é gravado.
CREATE OR REPLACE FUNCTION public.registrar_email_interessado(p_email text, p_club text, p_pv text DEFAULT NULL)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_email text := lower(btrim(coalesce(p_email, '')));
BEGIN
  IF length(v_email) > 254 OR v_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]{2,}$' THEN
    RETURN;
  END IF;
  IF v_email = 'betoborelli9@gmail.com' THEN
    RETURN; -- dados de controle do e-mail master: intocáveis
  END IF;
  IF (SELECT count(*) FROM public.votos_pendentes WHERE created_at > now() - interval '1 hour') >= 120 THEN
    RETURN;
  END IF;
  PERFORM public.register_pending_vote(v_email, p_club, p_pv);
END;
$$;
REVOKE ALL ON FUNCTION public.registrar_email_interessado(text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.registrar_email_interessado(text, text, text) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
