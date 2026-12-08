-- Lista de votos por time para o administrador copiar e enviar (botão "Votos por time").
-- Só leitura. Mesma contagem e mesmo agrupamento de nomes do ranking público (get_ranking_with_growth, global),
-- mas SEM os votos de teste (status_integridade = 'ficticio'): o texto vai para parceiros e torcedores.
CREATE OR REPLACE FUNCTION public.admin_ranking_real()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_master(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;

  WITH base AS (
    SELECT v.clube_nome, COALESCE(v.status_integridade, '') = 'ficticio' AS teste
    FROM public.votos v
    WHERE v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  ),
  filtered AS (
    SELECT
      clube_nome,
      btrim(
        regexp_replace(
          regexp_replace(
            unaccent(lower(btrim(clube_nome))),
            '(^|\s)(futebol clube|clube de futebol|esporte clube|esporte e clube|sport club|football club|atletico clube|clube atletico|associacao atletica|clube|atletico|fc|ec|sc|cf|ac)(\s|$)',
            ' ', 'gi'
          ),
          '\s+', ' ', 'g'
        )
      ) AS canonical_key
    FROM base
    WHERE NOT teste
  ),
  grouped AS (
    SELECT
      count(*) AS votes,
      (
        SELECT f2.clube_nome
        FROM filtered f2
        WHERE f2.canonical_key = filtered.canonical_key
        GROUP BY f2.clube_nome
        ORDER BY count(*) DESC, length(f2.clube_nome) DESC
        LIMIT 1
      ) AS club
    FROM filtered
    WHERE canonical_key <> ''
    GROUP BY canonical_key
  )
  SELECT jsonb_build_object(
    'clubes', COALESCE((SELECT jsonb_agg(jsonb_build_object('club', g.club, 'votes', g.votes) ORDER BY g.votes DESC, g.club) FROM grouped g), '[]'::jsonb),
    'testes_fora', (SELECT count(*) FROM base WHERE teste)
  ) INTO result;

  RETURN result;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_ranking_real() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_ranking_real() TO authenticated;
