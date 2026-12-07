-- Limite do link mágico (07/12/2026).
-- A função heart-club-auth grava um token em auth_tokens e dispara um e-mail
-- (Resend) a cada chamada, sem limite: qualquer um conseguia gerar tokens e
-- e-mails em loop para um endereço. Agora o banco barra o 11º token do mesmo
-- e-mail dentro de 1 hora (erro 'magic_link_rate_limited', SQLSTATE P0429),
-- e a função devolve HTTP 429 com esse código para a tela avisar o torcedor.
-- O pico legítimo histórico foi de 8 links/e-mail/hora (testes do dono), por
-- isso o teto é 10/hora: folga para uso normal, corte para abuso.

CREATE OR REPLACE FUNCTION public.enforce_magic_link_limit()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  v_count integer;
BEGIN
  SELECT count(*) INTO v_count
  FROM public.auth_tokens
  WHERE lower(email) = lower(NEW.email)
    AND created_at > now() - interval '1 hour';

  IF v_count >= 10 THEN
    RAISE EXCEPTION 'magic_link_rate_limited'
      USING ERRCODE = 'P0429';
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS auth_tokens_magic_link_limit ON public.auth_tokens;

CREATE TRIGGER auth_tokens_magic_link_limit
BEFORE INSERT ON public.auth_tokens
FOR EACH ROW
EXECUTE FUNCTION public.enforce_magic_link_limit();

NOTIFY pgrst, 'reload schema';
