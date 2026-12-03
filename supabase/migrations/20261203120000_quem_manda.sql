-- Visual novo: "Quem manda no mundo?" — o time mais votado de cada lugar (país, estado, cidade, bairro).
-- Só LEITURA: devolve, por lugar, os clubes mais votados (até p_limit) e o total de votos do lugar.
-- Mesmas regras de lugar do get_heatmap_data (voto original, aprovado, BR/Brasil/Brazil viram "Brazil", sigla do estado vira nome).
-- Não altera nenhuma tabela nem função existente.
CREATE OR REPLACE FUNCTION public.get_dominant_clubs(p_level text, p_filter text DEFAULT NULL::text, p_limit integer DEFAULT 12)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result json;
  uf_to_name jsonb := '{"AC":"Acre","AL":"Alagoas","AP":"Amapá","AM":"Amazonas","BA":"Bahia","CE":"Ceará","DF":"Distrito Federal","ES":"Espírito Santo","GO":"Goiás","MA":"Maranhão","MT":"Mato Grosso","MS":"Mato Grosso do Sul","MG":"Minas Gerais","PA":"Pará","PB":"Paraíba","PR":"Paraná","PE":"Pernambuco","PI":"Piauí","RJ":"Rio de Janeiro","RN":"Rio Grande do Norte","RS":"Rio Grande do Sul","RO":"Rondônia","RR":"Roraima","SC":"Santa Catarina","SP":"São Paulo","SE":"Sergipe","TO":"Tocantins"}'::jsonb;
  name_to_uf jsonb := '{"Acre":"AC","Alagoas":"AL","Amapá":"AP","Amazonas":"AM","Bahia":"BA","Ceará":"CE","Distrito Federal":"DF","Espírito Santo":"ES","Goiás":"GO","Maranhão":"MA","Mato Grosso":"MT","Mato Grosso do Sul":"MS","Minas Gerais":"MG","Pará":"PA","Paraíba":"PB","Paraná":"PR","Pernambuco":"PE","Piauí":"PI","Rio de Janeiro":"RJ","Rio Grande do Norte":"RN","Rio Grande do Sul":"RS","Rondônia":"RO","Roraima":"RR","Santa Catarina":"SC","São Paulo":"SP","Sergipe":"SE","Tocantins":"TO"}'::jsonb;
  uf_filter text := name_to_uf->>p_filter;
  is_brazil boolean := (p_filter IS NOT NULL AND lower(p_filter) IN ('br','brasil','brazil'));
  v_limit integer := LEAST(GREATEST(COALESCE(p_limit, 12), 1), 50);
BEGIN
  IF p_level NOT IN ('country','state','city','neighborhood') THEN
    RETURN '[]'::json;
  END IF;

  WITH v0 AS (
    SELECT v.clube_nome AS club,
           COALESCE(NULLIF(v.voto_pais,''), NULLIF(v.pais,''), NULLIF(p.pais,'')) AS pais_raw,
           COALESCE(NULLIF(v.estado,''), NULLIF(p.estado,'')) AS estado_raw,
           COALESCE(NULLIF(v.voto_cidade,''), NULLIF(v.cidade,''), NULLIF(p.cidade,'')) AS cidade_raw,
           COALESCE(NULLIF(v.bairro,''), NULLIF(p.bairro,'')) AS bairro_raw
    FROM public.votos v
    LEFT JOIN public.profiles p ON p.id = v.user_id AND p.address_confirmed = true
    WHERE v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  ), base AS (
    SELECT club,
      CASE p_level
        WHEN 'country' THEN CASE WHEN lower(COALESCE(pais_raw,'')) IN ('br','brasil','brazil') THEN 'Brazil' ELSE COALESCE(pais_raw, 'Não informado') END
        WHEN 'state' THEN COALESCE(uf_to_name->>estado_raw, estado_raw, 'Não informado')
        WHEN 'city' THEN COALESCE(cidade_raw, 'Não informado')
        WHEN 'neighborhood' THEN bairro_raw
      END AS region
    FROM v0
    WHERE CASE p_level
      WHEN 'country' THEN true
      WHEN 'state' THEN (p_filter IS NULL OR pais_raw = p_filter OR (is_brazil AND lower(COALESCE(pais_raw,'')) IN ('br','brasil','brazil')))
      WHEN 'city' THEN (p_filter IS NULL OR estado_raw = p_filter OR (uf_filter IS NOT NULL AND estado_raw = uf_filter)
                        OR pais_raw = p_filter
                        OR (lower(p_filter) IN ('br','brasil','brazil') AND lower(COALESCE(pais_raw,'')) IN ('br','brasil','brazil')))
      WHEN 'neighborhood' THEN (cidade_raw = p_filter AND bairro_raw IS NOT NULL AND length(trim(bairro_raw)) > 0)
      ELSE false
    END
  ), per AS (
    SELECT region, club, count(*) AS votes FROM base WHERE region IS NOT NULL AND club IS NOT NULL GROUP BY 1, 2
  ), ranked AS (
    SELECT region, club, votes,
           sum(votes) OVER (PARTITION BY region) AS total,
           row_number() OVER (PARTITION BY region ORDER BY votes DESC, club) AS rn
    FROM per
  )
  SELECT COALESCE(json_agg(json_build_object('region', region, 'club', club, 'votes', votes, 'total', total)
                           ORDER BY total DESC, region, votes DESC, club), '[]'::json)
  INTO result
  FROM ranked WHERE rn <= v_limit;

  RETURN COALESCE(result, '[]'::json);
END;
$function$;

GRANT EXECUTE ON FUNCTION public.get_dominant_clubs(text, text, integer) TO anon, authenticated;
