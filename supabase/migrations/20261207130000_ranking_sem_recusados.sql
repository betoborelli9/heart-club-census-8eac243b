-- Ranking SEM votos recusados (07/12/2026).
-- Voto recusado pelo Admin (status_aprovacao = 'recusado' em AdminAuditTable)
-- continuava contando no ranking e nos totais por região, porque as funções
-- filtravam só is_original_vote. Agora votos recusados saem das duas contas.
-- Corpos idênticos aos de 20261206140000_pais_canonico_ranking (teto 100000 +
-- país canônico), só entra o filtro de recusado.
-- País canônico no ranking (decisão do dono em 06/12/2026).
-- Os votos foram gravados com três grafias para o Brasil ("BR" normalizado no voto,
-- "Brasil" vindo do perfil, "Brazil" da API) e cada recorte ("Ranking do Brasil") só
-- enxergava a sua: a contagem saía menor e o percentual, maior. Os chips mostravam
-- "BR · 96" e "Brasil · 8" como se fossem países diferentes.
-- Agora o filtro de país e o agrupamento de regiões comparam pelo nome canônico
-- (BR/Brazil/Brasil = um só Brasil; demais países por lower(unaccent(...))).
-- Inclui também o teto de 100000 clubes da migration anterior (20261206130000),
-- para esta valer sozinha se aplicada por último/isolada.
CREATE OR REPLACE FUNCTION public.get_ranking_with_growth(p_level text, p_value text DEFAULT NULL::text, p_limit integer DEFAULT 50)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
    WITH filtered AS (
      SELECT
        v.clube_nome,
        v.created_at,
        btrim(
          regexp_replace(
            regexp_replace(
              unaccent(lower(btrim(v.clube_nome))),
              '(^|\s)(futebol clube|clube de futebol|esporte clube|esporte e clube|sport club|football club|atletico clube|clube atletico|associacao atletica|clube|atletico|fc|ec|sc|cf|ac)(\s|$)',
              ' ', 'gi'
            ),
            '\s+', ' ', 'g'
          )
        ) AS canonical_key
      FROM public.votos v
      WHERE v.is_original_vote = true
        AND v.status_aprovacao IS DISTINCT FROM 'recusado'
        AND (
          p_level = 'global'
          OR (p_level = 'country' AND (
            CASE WHEN unaccent(lower(btrim(COALESCE(NULLIF(v.voto_pais,''), NULLIF(v.pais,''))))) IN ('br','brazil','brasil') THEN 'brasil'
                 ELSE unaccent(lower(btrim(COALESCE(NULLIF(v.voto_pais,''), NULLIF(v.pais,''))))) END
            =
            CASE WHEN unaccent(lower(btrim(COALESCE(p_value,'')))) IN ('br','brazil','brasil') THEN 'brasil'
                 ELSE unaccent(lower(btrim(COALESCE(p_value,'')))) END
          ))
          OR (p_level = 'state' AND v.estado = p_value)
          OR (p_level = 'city' AND COALESCE(NULLIF(v.voto_cidade,''), NULLIF(v.cidade,'')) = p_value)
          OR (p_level = 'neighborhood' AND v.bairro = p_value)
        )
    ),
    grouped AS (
      SELECT
        canonical_key,
        count(*) AS votes,
        count(*) FILTER (WHERE created_at > now() - interval '24 hours') AS growth_24h,
        count(*) FILTER (WHERE created_at > now() - interval '7 days') AS growth_7d,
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
    SELECT club, votes, growth_24h, growth_7d
    FROM grouped
    ORDER BY votes DESC
    LIMIT LEAST(GREATEST(p_limit, 1), 100000)
  ) t;
  RETURN result;
END;
$function$;

CREATE OR REPLACE FUNCTION public.get_distinct_regions(p_level text, p_parent text DEFAULT NULL)
RETURNS json
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  IF p_level = 'country' THEN
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
      WITH base AS (
        SELECT
          COALESCE(NULLIF(voto_pais,''), NULLIF(pais,'')) AS raw_name,
          CASE WHEN unaccent(lower(btrim(COALESCE(NULLIF(voto_pais,''), NULLIF(pais,''))))) IN ('br','brazil','brasil') THEN 'brasil'
               ELSE unaccent(lower(btrim(COALESCE(NULLIF(voto_pais,''), NULLIF(pais,''))))) END AS canon_key
        FROM public.votos
        WHERE is_original_vote = true
          AND status_aprovacao IS DISTINCT FROM 'recusado'
      ),
      filt AS (
        SELECT * FROM base
        WHERE raw_name IS NOT NULL AND btrim(raw_name) <> ''
      ),
      grouped AS (
        SELECT
          canon_key,
          count(*) AS votes,
          (
            SELECT b2.raw_name FROM filt b2
            WHERE b2.canon_key = filt.canon_key
            GROUP BY b2.raw_name
            ORDER BY count(*) DESC
            LIMIT 1
          ) AS display_name
        FROM filt
        GROUP BY canon_key
      )
      SELECT
        CASE WHEN canon_key = 'brasil' THEN 'Brasil' ELSE display_name END AS name,
        votes
      FROM grouped
      ORDER BY votes DESC
      LIMIT 100
    ) t;
  ELSIF p_level = 'state' THEN
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
      SELECT estado AS name, count(*) AS votes FROM public.votos
      WHERE is_original_vote = true AND estado IS NOT NULL
        AND (p_parent IS NULL OR (
          CASE WHEN unaccent(lower(btrim(COALESCE(NULLIF(voto_pais,''), NULLIF(pais,''))))) IN ('br','brazil','brasil') THEN 'brasil'
               ELSE unaccent(lower(btrim(COALESCE(NULLIF(voto_pais,''), NULLIF(pais,''))))) END
          =
          CASE WHEN unaccent(lower(btrim(COALESCE(p_parent,'')))) IN ('br','brazil','brasil') THEN 'brasil'
               ELSE unaccent(lower(btrim(COALESCE(p_parent,'')))) END
        ))
      GROUP BY 1 HAVING COALESCE(NULLIF(estado,''), NULLIF(estado,'')) IS NOT NULL
      ORDER BY votes DESC LIMIT 100
    ) t;
  ELSIF p_level = 'city' THEN
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
      SELECT COALESCE(NULLIF(voto_cidade,''), NULLIF(cidade,'')) AS name, count(*) AS votes FROM public.votos
      WHERE is_original_vote = true AND COALESCE(NULLIF(voto_cidade,''), NULLIF(cidade,'')) IS NOT NULL
        AND (p_parent IS NULL OR estado = p_parent)
      GROUP BY 1 HAVING COALESCE(NULLIF(voto_cidade,''), NULLIF(cidade,'')) IS NOT NULL
      ORDER BY votes DESC LIMIT 200
    ) t;
  ELSIF p_level = 'neighborhood' THEN
    SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) INTO result FROM (
      SELECT bairro AS name, count(*) AS votes FROM public.votos
      WHERE is_original_vote = true AND bairro IS NOT NULL AND length(trim(bairro)) > 0
        AND (p_parent IS NULL OR COALESCE(NULLIF(voto_cidade,''), NULLIF(cidade,'')) = p_parent)
      GROUP BY 1 HAVING COALESCE(NULLIF(bairro,''), NULLIF(bairro,'')) IS NOT NULL
      ORDER BY votes DESC LIMIT 200
    ) t;
  END IF;
  RETURN COALESCE(result, '[]'::json);
END;
$function$;

NOTIFY pgrst, 'reload schema';
