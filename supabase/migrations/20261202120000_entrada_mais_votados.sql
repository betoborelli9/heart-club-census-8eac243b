-- ENTRADA: "Mais votados até agora" — os clubes com mais votos do Heart Club, SÓ OS NOMES (sem quantidade de votos), para o
-- visitante tocar no escudo do seu time sem digitar. Público de propósito: não revela número nenhum.
CREATE OR REPLACE FUNCTION public.entrada_mais_votados(p_limit integer DEFAULT 6)
RETURNS text[]
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE(array_agg(clube_nome ORDER BY votos DESC, clube_nome), ARRAY[]::text[])
  FROM (
    SELECT clube_nome, count(*) AS votos
    FROM public.votos
    WHERE is_original_vote = true AND status_aprovacao = 'aprovado' AND clube_nome IS NOT NULL AND length(trim(clube_nome)) > 0
    GROUP BY clube_nome
    ORDER BY votos DESC, clube_nome
    LIMIT LEAST(GREATEST(p_limit, 1), 12)
  ) t;
$$;
REVOKE ALL ON FUNCTION public.entrada_mais_votados(integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.entrada_mais_votados(integer) TO anon, authenticated;
NOTIFY pgrst, 'reload schema';
