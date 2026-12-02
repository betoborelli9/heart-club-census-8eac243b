-- EMBAIXADOR DE CADA TIME: quem tem mais INDICADOS entre os torcedores daquele time; se alguém passar, perde o posto.
-- Regras: só conta indicado com VOTO CONFIRMADO (original e aprovado); cada amigo conta UMA vez, para UM único embaixador (o do
-- primeiro link usado); ninguém conta a si mesmo. Soma-se à trava antifraude que já existe (mesmo roteador/aparelho).
-- Só devolve NOME CURTO ("Carlos M.") e cidade — nunca e-mail, telefone nem id de outra pessoa.

-- Auxiliar interna (sem acesso de fora): ranking dos embaixadores de um time.
CREATE OR REPLACE FUNCTION public.hc_ranking_embaixadores(p_club text)
RETURNS TABLE (uid uuid, n integer, first_at timestamptz, pos bigint, nome text, cidade text)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  WITH first_ref AS (
    SELECT DISTINCT ON (i.indicado_id) i.embaixador_id, i.indicado_id, i.created_at
    FROM public.indicacoes i
    ORDER BY i.indicado_id, i.created_at ASC
  ),
  confirmed AS (
    SELECT fr.embaixador_id, fr.indicado_id, fr.created_at
    FROM first_ref fr
    WHERE fr.embaixador_id <> fr.indicado_id
      AND EXISTS (SELECT 1 FROM public.votos v WHERE v.user_id = fr.indicado_id AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado')
  ),
  fans AS (
    SELECT DISTINCT v.user_id FROM public.votos v
    WHERE v.is_original_vote = true AND v.status_aprovacao = 'aprovado' AND v.clube_nome = p_club
  ),
  by_ref AS (
    SELECT c.embaixador_id AS uid, count(*)::int AS n, min(c.created_at) AS first_at
    FROM confirmed c JOIN fans f ON f.user_id = c.embaixador_id
    GROUP BY c.embaixador_id
  )
  SELECT b.uid, b.n, b.first_at,
         row_number() OVER (ORDER BY b.n DESC, b.first_at ASC),
         CASE
           WHEN p.nome_exibicao IS NULL OR btrim(p.nome_exibicao) = '' THEN 'Torcedor'
           ELSE initcap(split_part(btrim(p.nome_exibicao), ' ', 1))
                || CASE WHEN split_part(btrim(p.nome_exibicao), ' ', 2) <> '' THEN ' ' || upper(left(split_part(btrim(p.nome_exibicao), ' ', 2), 1)) || '.' ELSE '' END
         END,
         p.cidade
  FROM by_ref b LEFT JOIN public.profiles p ON p.id = b.uid;
$$;
REVOKE ALL ON FUNCTION public.hc_ranking_embaixadores(text) FROM PUBLIC, anon, authenticated;

-- Para a tela: top da disputa, a minha posição, quanto o líder tem e há quantos dias ele está no posto.
CREATE OR REPLACE FUNCTION public.embaixadores_do_time(p_club text, p_limit integer DEFAULT 5)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_top json;
  v_me json;
  v_leader uuid;
  v_leader_n integer;
  v_second_n integer;
  v_days integer;
BEGIN
  IF p_club IS NULL OR btrim(p_club) = '' THEN
    RETURN json_build_object('top', '[]'::json, 'me', NULL, 'leader_n', 0, 'leader_days', NULL);
  END IF;

  SELECT COALESCE(json_agg(json_build_object('pos', t.pos, 'nome', t.nome, 'cidade', t.cidade, 'indicados', t.n, 'is_me', t.uid = v_uid) ORDER BY t.pos), '[]'::json)
    INTO v_top
    FROM (SELECT * FROM public.hc_ranking_embaixadores(p_club) ORDER BY pos LIMIT LEAST(GREATEST(COALESCE(p_limit, 5), 1), 10)) t;

  SELECT json_build_object('pos', r.pos, 'indicados', r.n) INTO v_me FROM public.hc_ranking_embaixadores(p_club) r WHERE r.uid = v_uid;
  SELECT r.uid, r.n INTO v_leader, v_leader_n FROM public.hc_ranking_embaixadores(p_club) r WHERE r.pos = 1;
  SELECT r.n INTO v_second_n FROM public.hc_ranking_embaixadores(p_club) r WHERE r.pos = 2;

  -- no posto há X dias: desde que o líder passou o 2º colocado (a indicação nº "segundo + 1" dele); sem 2º, desde a 1ª indicação
  IF v_leader IS NOT NULL THEN
    SELECT EXTRACT(day FROM now() - x.created_at)::int INTO v_days
      FROM (
        SELECT fr.created_at
        FROM (SELECT DISTINCT ON (i.indicado_id) i.embaixador_id, i.indicado_id, i.created_at FROM public.indicacoes i ORDER BY i.indicado_id, i.created_at ASC) fr
        WHERE fr.embaixador_id = v_leader AND fr.embaixador_id <> fr.indicado_id
          AND EXISTS (SELECT 1 FROM public.votos v WHERE v.user_id = fr.indicado_id AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado')
        ORDER BY fr.created_at ASC
        OFFSET COALESCE(v_second_n, 0) LIMIT 1
      ) x;
  END IF;

  RETURN json_build_object('top', v_top, 'me', v_me, 'leader_n', COALESCE(v_leader_n, 0), 'leader_days', v_days);
END;
$$;
REVOKE ALL ON FUNCTION public.embaixadores_do_time(text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.embaixadores_do_time(text, integer) TO authenticated;
NOTIFY pgrst, 'reload schema';
