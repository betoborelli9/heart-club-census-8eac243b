-- CENSO V2 (23/12/2026, pedido do Beto): escolaridade, profissão agrupada por área e medição por etapa.
-- Só ACRESCENTA: nenhuma resposta existente é alterada (as profissões antigas são agrupadas na leitura, não regravadas).
-- Aplicar ANTES de publicar o site.

-- 1) Escolaridade: uma coluna nova, opcional, só com os 6 valores dos botões.
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS escolaridade text
  CHECK (escolaridade IS NULL OR escolaridade IN ('fundamental', 'medio', 'tecnico', 'superior_incompleto', 'superior_completo', 'pos_graduacao'));

-- 2) Área da profissão: "professor", "Professora", "prof" e "docente" = Educação. Vazio = null (não respondeu).
--    A ordem importa: a primeira regra que bate vale. As profissões da lista do site são conferidas uma a uma no teste.
CREATE OR REPLACE FUNCTION public.censo_area_profissao(p text)
RETURNS text
LANGUAGE sql
STABLE
SET search_path TO 'public', 'extensions'
AS $function$
  SELECT CASE
    WHEN t = '' THEN NULL
    WHEN t ~ 'prefiro nao|nao informar' THEN 'Prefere não dizer'
    WHEN t ~ '\m(estudant|alun|universitari|estagiari)' THEN 'Estudante'
    WHEN t ~ '\m(aposentad|pensionista)' THEN 'Aposentado'
    WHEN t ~ 'educador\S* fisic|personal|\mmedic|enferm|dentist|odonto|farmac|fisioterap|nutricion|psicolog|veterinari|cuidador|biomedic|fonoaudi' THEN 'Saúde'
    WHEN t ~ '\mprof\M|profess|docente|pedagog|educador|diretor\S* de escola|pesquisador' THEN 'Educação'
    WHEN t ~ 'agricult|agronom|produtor\S* rural|trabalhador\S* rural|agricol|pecuar|fazendeir|lavrador|pescador|tratorista|vaqueir' THEN 'Agricultura'
    WHEN t ~ 'programador|desenvolvedor|analista de (sistemas|dados)|informatica|software|designer digital|\mti\M' THEN 'Tecnologia'
    WHEN t ~ 'pedreir|servente|arquitet|engenheir\S* civil|eletricista|\mpintor|encanador|marceneir|carpinteir|mestre de obra|serralheir|soldador' THEN 'Construção'
    WHEN t ~ 'motorist|caminhon|entregador|motoboy|taxista|\mpiloto|\muber\M' THEN 'Transporte'
    WHEN t ~ 'vendedor|vendas|comerci|empresari|empreendedor|lojist|operador\S* de caixa|acougueir|corretor' THEN 'Comércio'
    WHEN t ~ 'administra|auxiliar|advogad|contador|contabil|bancari|servidor|funcionari\S* publico|policia|militar|bombeir|seguranca|vigilante|autonom|cabeleireir|barbeir|manicure|cozinh|\mchef\M|garco|padeir|diarista|domestic|servicos gerais|zelador|porteiro|recepcion|atendente|telemarketing|mecanic|costureir|\mrh\M|assistente|publicit|marketing|jornalist|radialist|fotograf|videomaker|designer|music|procurador|escriturari|artesa|\mgari\M' THEN 'Serviços'
    ELSE 'Outra'
  END
  FROM (SELECT btrim(unaccent(lower(replace(coalesce(p, ''), '(a)', '')))) AS t) x;
$function$;
REVOKE ALL ON FUNCTION public.censo_area_profissao(text) FROM PUBLIC, anon, authenticated;

-- 3) Medição da ficha: etapa + ação, uma vez por torcedor. Nunca guarda a resposta. Some junto com a conta.
CREATE TABLE IF NOT EXISTS public.censo_passos (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  etapa text NOT NULL CHECK (etapa IN ('territorio', 'nascimento_genero', 'profissao', 'escolaridade', 'whatsapp', 'fim')),
  acao text NOT NULL CHECK (acao IN ('viu', 'respondeu', 'pulou')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, etapa, acao)
);
ALTER TABLE public.censo_passos ENABLE ROW LEVEL SECURITY; -- sem política: ninguém lê nem grava direto
REVOKE ALL ON TABLE public.censo_passos FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.registrar_passo_censo(p_etapa text, p_acao text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $function$
BEGIN
  IF auth.uid() IS NULL
     OR p_etapa IS NULL OR p_etapa NOT IN ('territorio', 'nascimento_genero', 'profissao', 'escolaridade', 'whatsapp', 'fim')
     OR p_acao IS NULL OR p_acao NOT IN ('viu', 'respondeu', 'pulou') THEN RETURN; END IF;
  INSERT INTO public.censo_passos (user_id, etapa, acao) VALUES (auth.uid(), p_etapa, p_acao) ON CONFLICT DO NOTHING;
END;
$function$;
REVOKE ALL ON FUNCTION public.registrar_passo_censo(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.registrar_passo_censo(text, text) TO authenticated;

-- 4) Painel do Admin (dono e gestor), só números somados.
--    'novos' = quem abriu a ficha devendo alguma das 3 perguntas antigas: é o grupo comparável com o "antes".
CREATE OR REPLACE FUNCTION public.admin_get_censo_painel()
RETURNS json
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  WITH base AS (
    SELECT p.id, p.escolaridade, public.censo_area_profissao(p.profissao) AS area,
      (p.address_confirmed IS TRUE AND p.data_nascimento IS NOT NULL AND COALESCE(trim(p.genero), '') <> '' AND COALESCE(trim(p.profissao), '') <> '') AS tres
    FROM public.votos v JOIN public.profiles p ON p.id = v.user_id
    WHERE v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  ),
  novos AS (
    SELECT b.* FROM base b
    WHERE EXISTS (SELECT 1 FROM public.censo_passos c WHERE c.user_id = b.id AND c.acao = 'viu' AND c.etapa IN ('territorio', 'nascimento_genero', 'profissao'))
  )
  SELECT json_build_object(
    'total', (SELECT count(*) FROM base),
    'areas', (SELECT COALESCE(json_agg(json_build_object('nome', area, 'n', n) ORDER BY n DESC, area), '[]'::json)
              FROM (SELECT area, count(*) AS n FROM base WHERE area IS NOT NULL GROUP BY area) x),
    'escolaridade', (SELECT COALESCE(json_agg(json_build_object('nome', escolaridade, 'n', n) ORDER BY n DESC, escolaridade), '[]'::json)
              FROM (SELECT escolaridade, count(*) AS n FROM base WHERE escolaridade IS NOT NULL GROUP BY escolaridade) x),
    'medindo_desde', (SELECT min(created_at) FROM public.censo_passos),
    'novos', (SELECT count(*) FROM novos),
    'novos_tres', (SELECT count(*) FROM novos WHERE tres),
    'novos_todas', (SELECT count(*) FROM novos WHERE tres AND escolaridade IS NOT NULL),
    'etapas', (SELECT COALESCE(json_agg(json_build_object('etapa', etapa, 'viu', viu, 'respondeu', respondeu, 'pulou', pulou)), '[]'::json)
              FROM (SELECT etapa, count(DISTINCT user_id) FILTER (WHERE acao = 'viu') AS viu,
                           count(DISTINCT user_id) FILTER (WHERE acao = 'respondeu') AS respondeu,
                           count(DISTINCT user_id) FILTER (WHERE acao = 'pulou' AND NOT EXISTS (
                             SELECT 1 FROM public.censo_passos r WHERE r.user_id = c.user_id AND r.etapa = c.etapa AND r.acao = 'respondeu')) AS pulou
                    FROM public.censo_passos c GROUP BY etapa) x)
  ) INTO result;
  RETURN result;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_get_censo_painel() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_censo_painel() TO authenticated;

-- 5) Relatório dos torcedores ganha "falta escolaridade" (muda o formato da resposta: precisa recriar).
DROP FUNCTION IF EXISTS public.admin_get_fan_journey();
CREATE OR REPLACE FUNCTION public.admin_get_fan_journey()
 RETURNS TABLE(user_id uuid, nome text, email text, clube_nome text, cidade text, votou_em timestamp with time zone, ultimo_acesso timestamp with time zone, acessos bigint, viu_inicio boolean, viu_ranking boolean, viu_mapa boolean, viu_embaixador boolean, viu_clube boolean, viu_jogos boolean, viu_noticias boolean, falta_termos boolean, falta_endereco boolean, falta_nascimento boolean, falta_genero boolean, falta_profissao boolean, falta_whatsapp boolean, falta_escolaridade boolean)
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  RETURN QUERY
  WITH a AS (
    SELECT l.user_id AS uid,
      max(l.created_at) AS ultimo, count(*) AS n,
      bool_or(l.path = '/dashboard') AS i,
      bool_or(l.path IN ('/stats', '/estatisticas', '/ranking')) AS r,
      bool_or(l.path = '/mapa-calor') AS m,
      bool_or(l.path IN ('/embaixador', '/embaixadores', '/painel-embaixador')) AS e,
      bool_or(l.path LIKE '/clube/%') AS c,
      bool_or(l.path = '/jogos') AS j,
      bool_or(l.path = '/noticias') AS no
    FROM public.access_log l
    WHERE l.user_id IS NOT NULL
    GROUP BY l.user_id
  )
  SELECT
    p.id::uuid,
    COALESCE(NULLIF(trim(p.nome_exibicao), ''), 'Torcedor')::text,
    u.email::text,
    v.clube_nome::text,
    NULLIF(trim(COALESCE(p.cidade, '')), '')::text,
    v.created_at::timestamptz,
    a.ultimo::timestamptz,
    COALESCE(a.n, 0)::bigint,
    COALESCE(a.i, false), COALESCE(a.r, false), COALESCE(a.m, false), COALESCE(a.e, false),
    COALESCE(a.c, false), COALESCE(a.j, false), COALESCE(a.no, false),
    (p.terms_accepted_at IS NULL),
    (p.address_confirmed IS NOT TRUE),
    (p.data_nascimento IS NULL),
    (p.genero IS NULL OR trim(p.genero) = ''),
    (p.profissao IS NULL OR trim(p.profissao) = ''),
    (p.telefone IS NULL OR trim(p.telefone) = ''),
    (p.escolaridade IS NULL)
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  JOIN public.votos v ON v.user_id = p.id AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  LEFT JOIN a ON a.uid = p.id
  ORDER BY a.ultimo DESC NULLS LAST, v.created_at DESC;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_get_fan_journey() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_fan_journey() TO authenticated;

-- 6) Relatórios que já existem: mesma função, só a profissão passa a vir por área.
CREATE OR REPLACE FUNCTION public._raio_x_calc(p_club text, p_min integer)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
  WITH base AS (
    SELECT p.genero,
           p.data_nascimento,
           public.censo_area_profissao(p.profissao) AS profissao,
           nullif(btrim(v.cidade), '')    AS cidade
    FROM public.votos v
    LEFT JOIN public.profiles p ON p.id = v.user_id
    WHERE v.is_original_vote = true
      AND v.status_aprovacao = 'aprovado'
      AND unaccent(lower(v.clube_nome)) = unaccent(lower(btrim(p_club)))
  ),
  gen AS (
    SELECT count(*) FILTER (WHERE genero IS NOT NULL) AS resp,
           count(*) FILTER (WHERE lower(genero) = 'masculino') AS homens,
           count(*) FILTER (WHERE lower(genero) = 'feminino')  AS mulheres,
           count(*) FILTER (WHERE genero IS NOT NULL AND lower(genero) NOT IN ('masculino', 'feminino')) AS outros
    FROM base
  ),
  idade AS (
    SELECT count(*) AS resp,
           count(*) FILTER (WHERE a <= 20)            AS ate20,
           count(*) FILTER (WHERE a BETWEEN 21 AND 35) AS f21_35,
           count(*) FILTER (WHERE a BETWEEN 36 AND 50) AS f36_50,
           count(*) FILTER (WHERE a >= 51)            AS f51
    FROM (
      SELECT (extract(year FROM current_date) - extract(year FROM data_nascimento))::int AS a
      FROM base WHERE data_nascimento IS NOT NULL
    ) x
  ),
  prof AS (
    SELECT max(profissao) AS nome, count(*) AS n
    FROM base WHERE profissao IS NOT NULL
    GROUP BY unaccent(lower(profissao))
  ),
  prof_tot AS (SELECT coalesce(sum(n), 0)::int AS resp FROM prof),
  prof_top AS (SELECT nome, n FROM prof WHERE n >= 3 ORDER BY n DESC, nome LIMIT 3),
  cid AS (
    SELECT max(cidade) AS nome, count(*) AS n
    FROM base WHERE cidade IS NOT NULL
    GROUP BY unaccent(lower(cidade))
  ),
  cid_tot AS (SELECT coalesce(sum(n), 0)::int AS resp FROM cid),
  cid_top AS (SELECT nome, n FROM cid WHERE n >= 3 ORDER BY n DESC, nome LIMIT 3)
  SELECT jsonb_build_object(
    'minimo', p_min,
    'total_votos', (SELECT count(*) FROM base),
    'genero', (SELECT CASE WHEN resp >= p_min
        THEN jsonb_build_object('resp', resp, 'homens', homens, 'mulheres', mulheres, 'outros', outros)
        ELSE jsonb_build_object('resp', resp) END FROM gen),
    'idade', (SELECT CASE WHEN resp >= p_min
        THEN jsonb_build_object('resp', resp, 'ate20', ate20, 'f21_35', f21_35, 'f36_50', f36_50, 'f51', f51)
        ELSE jsonb_build_object('resp', resp) END FROM idade),
    'profissoes', (SELECT CASE WHEN pt.resp >= p_min
        THEN jsonb_build_object(
          'resp', pt.resp,
          'top', coalesce((SELECT jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome) FROM prof_top), '[]'::jsonb),
          'outras', pt.resp - coalesce((SELECT sum(n) FROM prof_top), 0)::int)
        ELSE jsonb_build_object('resp', pt.resp) END FROM prof_tot pt),
    'cidades', (SELECT CASE WHEN ct.resp >= p_min
        THEN jsonb_build_object(
          'resp', ct.resp,
          'top', coalesce((SELECT jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome) FROM cid_top), '[]'::jsonb),
          'outras', ct.resp - coalesce((SELECT sum(n) FROM cid_top), 0)::int)
        ELSE jsonb_build_object('resp', ct.resp) END FROM cid_tot ct)
  );
$function$;

CREATE OR REPLACE FUNCTION public.partner_get_overview()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public', 'extensions'
AS $function$
DECLARE
  r jsonb;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_partner(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;

  WITH base AS (
    SELECT v.clube_nome, nullif(btrim(v.pais), '') AS pais, nullif(btrim(v.estado), '') AS estado,
           nullif(btrim(v.cidade), '') AS cidade, v.created_at,
           p.genero, p.data_nascimento, public.censo_area_profissao(p.profissao) AS profissao
    FROM public.votos v
    LEFT JOIN public.profiles p ON p.id = v.user_id
    WHERE v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  ),
  tot AS (SELECT count(*)::int AS torcedores,
                 count(DISTINCT lower(clube_nome))::int AS clubes,
                 count(DISTINCT lower(pais))::int AS paises,
                 count(DISTINCT lower(cidade))::int AS cidades,
                 count(*) FILTER (WHERE created_at > now() - interval '24 hours')::int AS h24,
                 count(*) FILTER (WHERE created_at > now() - interval '7 days')::int AS d7,
                 count(*) FILTER (WHERE created_at > now() - interval '30 days')::int AS d30
          FROM base),
  dias AS (
    SELECT g::date AS dia, count(b.*)::int AS n
    FROM generate_series((current_date - 29), current_date, interval '1 day') g
    LEFT JOIN base b ON b.created_at::date = g::date
    GROUP BY g ORDER BY g
  ),
  clubes AS (SELECT max(clube_nome) AS nome, count(*)::int AS n FROM base GROUP BY lower(clube_nome) ORDER BY n DESC, 1 LIMIT 15),
  pa AS (SELECT max(pais) AS nome, count(*)::int AS n FROM base WHERE pais IS NOT NULL GROUP BY lower(pais)),
  es AS (SELECT max(estado) AS nome, count(*)::int AS n FROM base WHERE estado IS NOT NULL GROUP BY lower(estado)),
  ci AS (SELECT max(cidade) AS nome, count(*)::int AS n FROM base WHERE cidade IS NOT NULL GROUP BY lower(cidade)),
  gen AS (SELECT count(*) FILTER (WHERE genero IS NOT NULL)::int AS resp,
                 count(*) FILTER (WHERE lower(genero) = 'masculino')::int AS homens,
                 count(*) FILTER (WHERE lower(genero) = 'feminino')::int AS mulheres,
                 count(*) FILTER (WHERE genero IS NOT NULL AND lower(genero) NOT IN ('masculino', 'feminino'))::int AS outros
          FROM base),
  idade AS (
    SELECT count(*)::int AS resp,
           count(*) FILTER (WHERE a <= 20)::int AS ate20,
           count(*) FILTER (WHERE a BETWEEN 21 AND 35)::int AS f21_35,
           count(*) FILTER (WHERE a BETWEEN 36 AND 50)::int AS f36_50,
           count(*) FILTER (WHERE a >= 51)::int AS f51
    FROM (SELECT (extract(year FROM current_date) - extract(year FROM data_nascimento))::int AS a
          FROM base WHERE data_nascimento IS NOT NULL) x
  ),
  pr AS (SELECT max(profissao) AS nome, count(*)::int AS n FROM base WHERE profissao IS NOT NULL GROUP BY unaccent(lower(profissao))),
  emb AS (SELECT (SELECT count(*) FROM public.indicacoes)::int AS indicacoes,
                 (SELECT count(*) FROM public.share_events)::int AS compartilhamentos)
  SELECT jsonb_build_object(
    'gerado_em', now(),
    'totais', (SELECT to_jsonb(tot) FROM tot),
    'por_dia', (SELECT jsonb_agg(jsonb_build_object('dia', dia, 'n', n) ORDER BY dia) FROM dias),
    'clubes', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome), '[]'::jsonb) FROM clubes),
    'paises', jsonb_build_object(
        'top', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome), '[]'::jsonb) FROM (SELECT * FROM pa WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) x),
        'outros', (SELECT coalesce(sum(n), 0)::int FROM pa) - (SELECT coalesce(sum(n), 0)::int FROM (SELECT * FROM pa WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) y)),
    'estados', jsonb_build_object(
        'top', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome), '[]'::jsonb) FROM (SELECT * FROM es WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) x),
        'outros', (SELECT coalesce(sum(n), 0)::int FROM es) - (SELECT coalesce(sum(n), 0)::int FROM (SELECT * FROM es WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) y)),
    'cidades', jsonb_build_object(
        'top', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome), '[]'::jsonb) FROM (SELECT * FROM ci WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) x),
        'outros', (SELECT coalesce(sum(n), 0)::int FROM ci) - (SELECT coalesce(sum(n), 0)::int FROM (SELECT * FROM ci WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) y)),
    'genero', (SELECT to_jsonb(gen) FROM gen),
    'idade', (SELECT to_jsonb(idade) FROM idade),
    'profissoes', jsonb_build_object(
        'resp', (SELECT coalesce(sum(n), 0)::int FROM pr),
        'top', (SELECT coalesce(jsonb_agg(jsonb_build_object('nome', nome, 'n', n) ORDER BY n DESC, nome), '[]'::jsonb) FROM (SELECT * FROM pr WHERE n >= 3 ORDER BY n DESC, nome LIMIT 10) x)),
    'embaixadores', (SELECT to_jsonb(emb) FROM emb)
  ) INTO r;

  RETURN r;
END;
$function$;

CREATE OR REPLACE FUNCTION public.admin_get_socioeconomic_profile(p_club text DEFAULT NULL::text, p_state text DEFAULT NULL::text)
 RETURNS json
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  result json;
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  WITH base AS (
    SELECT v.*, p.profissao, p.classe_social, p.faixa_etaria, p.genero
    FROM public.votos v
    LEFT JOIN public.profiles p ON p.id = v.user_id
    WHERE v.is_original_vote = true
      AND (p_club IS NULL OR v.clube_nome = p_club)
      AND (p_state IS NULL OR v.estado = p_state)
  )
  SELECT json_build_object(
    'total_votes', (SELECT count(*) FROM base),
    'audited_real', (SELECT count(*) FROM base WHERE is_fraud_attempt = false),
    'suspicious', (SELECT count(*) FROM base WHERE is_fraud_attempt = true OR is_suspicious = true),
    'by_profession', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT COALESCE(NULLIF(profissao,''), 'Não informado') AS label, count(*) AS value
        FROM base GROUP BY 1 ORDER BY value DESC LIMIT 25
      ) t
    ),
    'by_area', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT public.censo_area_profissao(profissao) AS label, count(*) AS value
        FROM base WHERE public.censo_area_profissao(profissao) IS NOT NULL
        GROUP BY 1 ORDER BY value DESC, 1
      ) t
    ),
    'by_class', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT COALESCE(NULLIF(classe_social,''), 'N/A') AS label, count(*) AS value
        FROM base GROUP BY 1 ORDER BY label
      ) t
    ),
    'by_device', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT COALESCE(NULLIF(device_model,''), 'Desconhecido') AS label, count(*) AS value
        FROM base GROUP BY 1 ORDER BY value DESC LIMIT 20
      ) t
    ),
    'device_brand', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT
          CASE
            WHEN device_model ILIKE 'iPhone%' OR device_model ILIKE '%iPad%' OR device_model ILIKE '%iOS%' THEN 'iOS'
            WHEN device_model ILIKE '%Android%' OR device_model ILIKE 'Galaxy%' OR device_model ILIKE 'Samsung%'
              OR device_model ILIKE 'Xiaomi%' OR device_model ILIKE 'Motorola%' OR device_model ILIKE 'Pixel%' THEN 'Android'
            ELSE 'Outro'
          END AS label,
          count(*) AS value
        FROM base WHERE device_model IS NOT NULL
        GROUP BY 1 ORDER BY value DESC
      ) t
    ),
    'top_clubs_by_class', (
      SELECT COALESCE(json_agg(row_to_json(t)), '[]'::json) FROM (
        SELECT clube_nome AS club,
          COALESCE(NULLIF(classe_social,''), 'N/A') AS class,
          count(*) AS value
        FROM base GROUP BY 1,2 ORDER BY value DESC LIMIT 60
      ) t
    )
  ) INTO result;
  RETURN result;
END;
$function$;

NOTIFY pgrst, 'reload schema';
