-- EMBAIXADORES: o dono do projeto não concorre (sai da lista que o torcedor vê) e o Admin ganha a lista de TODOS os
-- embaixadores com o time do coração de cada um. Nenhum dado é apagado nem alterado: a contagem do dono continua guardada.

-- Para a tela do torcedor: igual à anterior, só que o dono fica fora do top, da liderança e das posições.
CREATE OR REPLACE FUNCTION public.embaixadores_do_time(p_club text, p_limit integer DEFAULT 5)
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_owner uuid;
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

  SELECT u.id INTO v_owner FROM auth.users u WHERE lower(u.email) = 'betoborelli9@gmail.com' LIMIT 1;

  WITH ranking AS (
    SELECT r.uid, r.n, r.nome, r.cidade, row_number() OVER (ORDER BY r.pos) AS pos
    FROM public.hc_ranking_embaixadores(p_club) r
    WHERE r.uid IS DISTINCT FROM v_owner
  )
  SELECT
    (SELECT COALESCE(json_agg(json_build_object('pos', t.pos, 'nome', t.nome, 'cidade', t.cidade, 'indicados', t.n, 'is_me', t.uid = v_uid) ORDER BY t.pos), '[]'::json)
       FROM (SELECT * FROM ranking ORDER BY pos LIMIT LEAST(GREATEST(COALESCE(p_limit, 5), 1), 10)) t),
    (SELECT json_build_object('pos', m.pos, 'indicados', m.n) FROM ranking m WHERE m.uid = v_uid),
    (SELECT l.uid FROM ranking l WHERE l.pos = 1),
    (SELECT l.n FROM ranking l WHERE l.pos = 1),
    (SELECT s.n FROM ranking s WHERE s.pos = 2)
  INTO v_top, v_me, v_leader, v_leader_n, v_second_n;

  -- o dono não concorre, mas continua vendo quantos votos vieram pelo link dele
  IF v_uid IS NOT NULL AND v_uid = v_owner THEN
    SELECT json_build_object('pos', NULL, 'indicados', r.n) INTO v_me FROM public.hc_ranking_embaixadores(p_club) r WHERE r.uid = v_uid;
  END IF;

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

-- Para o Admin: todos os embaixadores (a partir de 1 voto), de todos os times, do que trouxe mais para o que trouxe menos.
CREATE OR REPLACE FUNCTION public.admin_embaixadores()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_owner uuid;
  v_out json;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_master(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;

  SELECT u.id INTO v_owner FROM auth.users u WHERE lower(u.email) = 'betoborelli9@gmail.com' LIMIT 1;

  WITH first_ref AS (
    SELECT DISTINCT ON (i.indicado_id) i.embaixador_id, i.indicado_id, i.created_at
    FROM public.indicacoes i
    ORDER BY i.indicado_id, i.created_at ASC
  ),
  by_ref AS (
    SELECT fr.embaixador_id AS uid, count(*)::int AS n, max(fr.created_at) AS last_at
    FROM first_ref fr
    WHERE fr.embaixador_id <> fr.indicado_id
      AND fr.embaixador_id IS DISTINCT FROM v_owner
      AND EXISTS (SELECT 1 FROM public.votos v WHERE v.user_id = fr.indicado_id AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado')
    GROUP BY fr.embaixador_id
  )
  SELECT COALESCE(json_agg(json_build_object(
           'nome', COALESCE(NULLIF(btrim(p.nome_exibicao), ''), 'Torcedor'),
           'clube', c.clube_nome,
           'cidade', p.cidade,
           'votos', b.n
         ) ORDER BY b.n DESC, b.last_at ASC), '[]'::json)
    INTO v_out
    FROM by_ref b
    LEFT JOIN public.profiles p ON p.id = b.uid
    LEFT JOIN LATERAL (
      SELECT v.clube_nome FROM public.votos v
      WHERE v.user_id = b.uid AND v.is_original_vote = true AND v.status_aprovacao = 'aprovado'
      ORDER BY v.created_at LIMIT 1
    ) c ON true;

  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_embaixadores() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_embaixadores() TO authenticated;
NOTIFY pgrst, 'reload schema';
