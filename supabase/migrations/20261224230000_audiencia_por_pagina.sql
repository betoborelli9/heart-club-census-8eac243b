-- 24/12/2026: "Audiência por página" (Admin), para dar preço às páginas com parceiros. SÓ LEITURA e só números somados.
-- Pessoas diferentes, nunca cliques. 7 e 30 dias são dias COMPLETOS de Brasília (até ontem); hoje vem separado.
-- Ficam de fora: dono, admin, gestor (e os aparelhos deles) e as páginas de administração.
CREATE OR REPLACE FUNCTION public.admin_get_audiencia_paginas()
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  v_hoje date := (now() AT TIME ZONE 'America/Sao_Paulo')::date;
  r jsonb;
BEGIN
  IF public.is_staff(auth.uid()) IS NOT TRUE THEN
    RAISE EXCEPTION 'Access denied: admin role required' USING ERRCODE = '42501';
  END IF;

  WITH log AS MATERIALIZED (
    SELECT a.user_id, a.visitor_id::text AS aparelho, (a.created_at AT TIME ZONE 'America/Sao_Paulo')::date AS dia,
           rtrim(split_part(split_part(coalesce(a.path, ''), '?', 1), '#', 1), '/') AS path
      FROM public.access_log a
     WHERE a.created_at >= (v_hoje - 30)::timestamp AT TIME ZONE 'America/Sao_Paulo'
  ), equipe AS (
    SELECT u.id FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
     WHERE lower(u.email) = 'betoborelli9@gmail.com' OR p.role IN ('admin', 'gestor')
  ), aparelho_equipe AS (
    SELECT DISTINCT aparelho FROM log WHERE user_id IN (SELECT id FROM equipe)
  ), dono_aparelho AS ( -- aparelho de uma conta só: a visita antes do login é da mesma pessoa
    SELECT aparelho, min(user_id::text) AS conta FROM log WHERE user_id IS NOT NULL GROUP BY aparelho HAVING count(DISTINCT user_id) = 1
  ), base AS MATERIALIZED (
    SELECT coalesce(l.user_id::text, d.conta, l.aparelho) AS pessoa, l.dia,
           CASE WHEN l.path ~ '^/clube/[0-9]+$' THEN split_part(l.path, '/', 3) END AS clube,
           CASE
             WHEN l.path = '/dashboard' THEN 'inicio'
             WHEN l.path IN ('/stats', '/ranking', '/estatisticas') THEN 'ranking'
             WHEN l.path = '/mapa-calor' THEN 'mapa'
             WHEN l.path LIKE '/clube/%' THEN 'clubes'
             WHEN l.path = '/jogos' THEN 'jogos'
             WHEN l.path = '/noticias' THEN 'noticias'
             WHEN l.path IN ('/embaixador', '/embaixadores', '/painel-embaixador') THEN 'embaixador'
             WHEN l.path = '/simpatias' THEN 'simpatias'
             WHEN l.path = '/completar-perfil' THEN 'censo'
             WHEN l.path = '/confirmar-voto' THEN 'confirmar'
             WHEN l.path IN ('', '/entrar', '/login', '/voting', '/splash', '/convite') OR l.path LIKE '/time/%' THEN 'entrada'
           END AS pagina
      FROM log l LEFT JOIN dono_aparelho d ON d.aparelho = l.aparelho
     WHERE (l.user_id IS NULL OR l.user_id NOT IN (SELECT id FROM equipe))
       AND (l.user_id IS NOT NULL OR l.aparelho NOT IN (SELECT aparelho FROM aparelho_equipe))
  ), chave AS ( -- a mesma conta serve para cada página, para cada clube e para o total do torcedor
    SELECT pagina AS k, pessoa, dia FROM base WHERE pagina IS NOT NULL
    UNION ALL SELECT 'clube:' || clube, pessoa, dia FROM base WHERE clube IS NOT NULL
    UNION ALL SELECT 'total', pessoa, dia FROM base WHERE pagina NOT IN ('entrada', 'confirmar')
  ), pessoa_k AS (
    SELECT k, pessoa, bool_or(dia = v_hoje) AS hoje,
           bool_or(dia BETWEEN v_hoje - 7 AND v_hoje - 1) AS d7, bool_or(dia BETWEEN v_hoje - 14 AND v_hoje - 8) AS d7a,
           count(DISTINCT dia) FILTER (WHERE dia < v_hoje) AS dias
      FROM chave GROUP BY k, pessoa
  ), num AS (
    SELECT k, count(*) FILTER (WHERE hoje) AS hoje, count(*) FILTER (WHERE d7) AS d7, count(*) FILTER (WHERE d7a) AS d7_antes,
           count(*) FILTER (WHERE dias >= 1) AS d30, count(*) FILTER (WHERE dias >= 2) AS voltaram, round(sum(dias) / 30.0, 1) AS media_dia
      FROM pessoa_k GROUP BY k
  ), por_dia AS (
    SELECT k, dia, count(DISTINCT pessoa) AS n FROM chave WHERE k NOT LIKE 'clube:%' GROUP BY k, dia
  ), nome_clube AS (
    SELECT DISTINCT ON (c.api_id::text) c.api_id::text AS api_id, c.nome FROM public.clubes_cache c
     WHERE c.api_id IS NOT NULL ORDER BY c.api_id::text, coalesce(c.feminino, false), c.atualizado_em DESC NULLS LAST
  )
  SELECT jsonb_build_object(
    'gerado_em', now(), 'hoje', v_hoje,
    'paginas', (SELECT coalesce(jsonb_agg(to_jsonb(n) ORDER BY n.d30 DESC, n.k), '[]') FROM num n WHERE n.k NOT LIKE 'clube:%'),
    'dias', (SELECT coalesce(jsonb_agg(to_jsonb(d) ORDER BY d.dia), '[]') FROM por_dia d),
    'clubes', (SELECT coalesce(jsonb_agg(to_jsonb(n) - 'k' || jsonb_build_object('id', substr(n.k, 7), 'nome', c.nome)
                 ORDER BY n.d30 DESC, c.nome), '[]')
                 FROM num n JOIN nome_clube c ON c.api_id = substr(n.k, 7) WHERE n.k LIKE 'clube:%')
  ) INTO r;
  RETURN r;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_get_audiencia_paginas() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_audiencia_paginas() TO authenticated;
