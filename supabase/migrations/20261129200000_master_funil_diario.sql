-- ENTRADAS NO SITE por dia (quantos abriram, tocaram num time, tocaram no Google e votaram), para o painel do Master.
-- Lê a tabela entrada_funil (contador anônimo de cada passo da porta de entrada). A trava é no banco: só o e-mail do
-- dono recebe linhas; qualquer outra conta recebe vazio.
CREATE OR REPLACE FUNCTION public.master_funil_diario(dias integer DEFAULT 14)
RETURNS TABLE (
  dia date,
  abriram integer,
  abriram_instagram integer,
  tocaram_time integer,
  tocaram_google integer,
  votaram integer
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    (f.created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
    count(DISTINCT f.visitor_id) FILTER (WHERE f.etapa = 'abriu')::int,
    count(DISTINCT f.visitor_id) FILTER (WHERE f.etapa = 'abriu' AND f.in_app)::int,
    count(DISTINCT f.visitor_id) FILTER (WHERE f.etapa = 'toque_time')::int,
    count(DISTINCT f.visitor_id) FILTER (WHERE f.etapa = 'toque_google')::int,
    count(DISTINCT f.visitor_id) FILTER (WHERE f.etapa = 'voto_gravado')::int
  FROM public.entrada_funil f
  WHERE lower(coalesce(auth.jwt() ->> 'email', '')) = 'betoborelli9@gmail.com'
    AND f.created_at > now() - make_interval(days => least(greatest(coalesce(dias, 14), 1), 90))
  GROUP BY 1
  ORDER BY 1 DESC;
$$;
REVOKE ALL ON FUNCTION public.master_funil_diario(integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.master_funil_diario(integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
