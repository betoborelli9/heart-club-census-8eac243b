-- RELATÓRIO DOS TORCEDORES (21/12/2026, pedido do Beto): TODO torcedor que votou (novo ou antigo, sem limite),
-- numa linha só: quais páginas já abriu, quais dados ainda faltam e quando entrou por último.
-- Só leitura. Só dono e gestor (is_staff). Tem nome e e-mail: NUNCA vai para relatório de parceiro.
CREATE OR REPLACE FUNCTION public.admin_get_fan_journey()
RETURNS TABLE(
  user_id uuid, nome text, email text, clube_nome text, cidade text, votou_em timestamptz,
  ultimo_acesso timestamptz, acessos bigint,
  viu_inicio boolean, viu_ranking boolean, viu_mapa boolean, viu_embaixador boolean, viu_clube boolean, viu_jogos boolean, viu_noticias boolean,
  falta_termos boolean, falta_endereco boolean, falta_nascimento boolean, falta_genero boolean, falta_profissao boolean, falta_whatsapp boolean
)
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
    (p.telefone IS NULL OR trim(p.telefone) = '')
  FROM public.profiles p
  JOIN auth.users u ON u.id = p.id
  JOIN public.votos v ON v.user_id = p.id AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
  LEFT JOIN a ON a.uid = p.id
  ORDER BY a.ultimo DESC NULLS LAST, v.created_at DESC;
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_get_fan_journey() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_fan_journey() TO authenticated;
