-- CENSO: o site do torcedor só mostra QUANTIDADE de votos depois que o censo passa de 10.000 votos no total (antes disso, só
-- porcentagem e posição). Esta função responde apenas sim/não — nunca devolve o total. Liga sozinha ao passar do limite.
-- (Admin e o e-mail master continuam vendo tudo: isso é decidido na tela.)
CREATE OR REPLACE FUNCTION public.censo_mostra_numeros()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT (SELECT count(*) FROM public.votos WHERE is_original_vote = true AND status_aprovacao = 'aprovado') >= 10000;
$$;
REVOKE ALL ON FUNCTION public.censo_mostra_numeros() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.censo_mostra_numeros() TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
