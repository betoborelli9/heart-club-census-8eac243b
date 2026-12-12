-- CENSO ABERTO (ordem do Beto, 11/12/2026): o torcedor passa a ver a QUANTIDADE de votos desde já, sem esperar o censo
-- chegar a 10.000. A porcentagem continua aparecendo, discreta, embaixo do número. A função segue respondendo só sim/não.
CREATE OR REPLACE FUNCTION public.censo_mostra_numeros()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT true;
$$;
REVOKE ALL ON FUNCTION public.censo_mostra_numeros() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.censo_mostra_numeros() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
