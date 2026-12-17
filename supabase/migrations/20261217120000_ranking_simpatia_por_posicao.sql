-- Ranking de simpatia por posição (pedido do Beto, 17/12/2026): o clube do coração é o 1º time;
-- sympathy_1 = 2º time, sympathy_2 = 3º, sympathy_3 = 4º, sympathy_4 = 5º. p_position = 0 junta as quatro.
-- Mesmo filtro do ranking do coração (get_ranking_with_growth): só voto original e aprovado, e o mesmo
-- agrupamento de nomes ("Goiânia" x "Goiânia Esporte Clube" = um clube só). Função NOVA, só leitura:
-- get_sympathy_ranking continua como estava para quem já a usa.
CREATE OR REPLACE FUNCTION public.get_sympathy_ranking_pos(p_position integer DEFAULT 0, p_limit integer DEFAULT 100000)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
    WITH unrolled AS (
      SELECT btrim(x.s) AS clube_nome
      FROM public.votos v,
        LATERAL (VALUES (1, v.sympathy_1), (2, v.sympathy_2), (3, v.sympathy_3), (4, v.sympathy_4)) AS x(pos, s)
      WHERE v.is_original_vote = true
        AND v.status_aprovacao = 'aprovado'
        AND x.s IS NOT NULL AND length(btrim(x.s)) > 0
        AND (COALESCE(p_position, 0) = 0 OR x.pos = p_position)
    ),
    filtered AS (
      SELECT
        clube_nome,
        btrim(
          regexp_replace(
            regexp_replace(
              unaccent(lower(clube_nome)),
              '(^|\s)(futebol clube|clube de futebol|esporte clube|esporte e clube|sport club|football club|atletico clube|clube atletico|associacao atletica|clube|atletico|fc|ec|sc|cf|ac)(\s|$)',
              ' ', 'gi'
            ),
            '\s+', ' ', 'g'
          )
        ) AS canonical_key
      FROM unrolled
    ),
    grouped AS (
      SELECT
        canonical_key,
        count(*) AS votes,
        (
          SELECT clube_nome
          FROM filtered f2
          WHERE f2.canonical_key = filtered.canonical_key
          GROUP BY clube_nome
          ORDER BY count(*) DESC, length(clube_nome) DESC
          LIMIT 1
        ) AS club
      FROM filtered
      WHERE canonical_key <> ''
      GROUP BY canonical_key
    )
    SELECT club, votes
    FROM grouped
    ORDER BY votes DESC, club
    LIMIT LEAST(GREATEST(COALESCE(p_limit, 100000), 1), 100000)
  ) t;
  RETURN result;
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_sympathy_ranking_pos(integer, integer) TO anon, authenticated;
