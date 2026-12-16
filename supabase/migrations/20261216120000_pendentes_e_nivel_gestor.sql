-- NÍVEL "GESTOR": vê todos os painéis do Admin e aprova ou recusa votos. NÃO apaga, não reseta, não envia campanha e não
-- muda permissões: todas as travas antigas (is_admin_or_master) continuam valendo só para o dono e para "admin".
-- ABA "PENDENTES": lista os votos suspeitos esperando decisão, cada um ao lado dos votos parecidos (mesmo IP ou aparelho).

CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT public.is_admin_or_master(_user_id)
      OR EXISTS (SELECT 1 FROM public.profiles p WHERE p.id = _user_id AND p.role = 'gestor');
$$;
REVOKE ALL ON FUNCTION public.is_staff(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated;

-- A trava que impede alterar voto passa a aceitar a decisão feita pelas duas funções de moderação abaixo (e só por elas:
-- a marca "hc.moderacao" é ligada dentro do banco, não dá para ligar pelo site).
DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.a_protect_vote_fields()'::regprocedure);
  IF position('hc.moderacao' in d) = 0 THEN
    n := replace(d, 'OR pg_trigger_depth() > 1 THEN', 'OR pg_trigger_depth() > 1
     OR current_setting(''hc.moderacao'', true) = ''on'' THEN');
    IF n = d THEN RAISE EXCEPTION 'não achei a trava dos votos para ajustar'; END IF;
    EXECUTE n;
  END IF;
END $patch$;

CREATE OR REPLACE FUNCTION public.admin_approve_vote(p_voto_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;

  PERFORM set_config('hc.moderacao', 'on', true);
  UPDATE public.votos
     SET is_fraud_attempt = false,
         is_suspicious = false,
         is_original_vote = true,
         potential_duplicate_user = false,
         status_integridade = 'aprovado',
         status_aprovacao = 'aprovado'
   WHERE id = p_voto_id;
  PERFORM set_config('hc.moderacao', 'off', true);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_approve_vote(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_approve_vote(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_reject_vote(p_voto_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'Access denied: admin role required';
  END IF;
  -- o voto do dono só o próprio dono mexe
  IF EXISTS (
    SELECT 1 FROM public.votos v JOIN auth.users u ON u.id = v.user_id
    WHERE v.id = p_voto_id AND lower(u.email) = 'betoborelli9@gmail.com' AND v.user_id <> auth.uid()
  ) THEN
    RAISE EXCEPTION 'Esse voto é protegido';
  END IF;

  PERFORM set_config('hc.moderacao', 'on', true);
  UPDATE public.votos
     SET status_aprovacao = 'recusado',
         is_suspicious = true,
         motivo_suspicao = 'Fraude manual detectada pelo Administrador.'
   WHERE id = p_voto_id;
  PERFORM set_config('hc.moderacao', 'off', true);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_reject_vote(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_reject_vote(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_votos_pendentes()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_out json;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;

  WITH base AS (
    SELECT v.id, v.clube_nome, v.created_at, v.status_aprovacao, v.motivo_suspicao,
           COALESCE(NULLIF(v.ip_address, ''), NULLIF(t.ip_address, '')) AS ip,
           COALESCE(NULLIF(v.fingerprint, ''), NULLIF(t.fingerprint, '')) AS aparelho,
           p.nome_exibicao AS nome, u.email
    FROM public.votos v
    LEFT JOIN LATERAL (SELECT vt.ip_address, vt.fingerprint FROM public.votos_tracking vt WHERE vt.voto_id = v.id LIMIT 1) t ON true
    LEFT JOIN public.profiles p ON p.id = v.user_id
    LEFT JOIN auth.users u ON u.id = v.user_id
    WHERE v.status_integridade IS DISTINCT FROM 'ficticio'
  )
  SELECT COALESCE(json_agg(json_build_object(
           'id', n.id, 'nome', n.nome, 'email', n.email, 'clube', n.clube_nome, 'quando', n.created_at, 'motivo', n.motivo_suspicao,
           'iguais', (
             SELECT COALESCE(json_agg(json_build_object(
                      'id', o.id, 'nome', o.nome, 'email', o.email, 'clube', o.clube_nome, 'quando', o.created_at, 'status', o.status_aprovacao,
                      'mesmo_ip', COALESCE(o.ip = n.ip, false), 'mesmo_aparelho', COALESCE(o.aparelho = n.aparelho, false)
                    ) ORDER BY o.created_at), '[]'::json)
             FROM base o
             WHERE o.id <> n.id AND (o.ip = n.ip OR o.aparelho = n.aparelho)
           )
         ) ORDER BY n.created_at), '[]'::json)
    INTO v_out
    FROM base n
   WHERE n.status_aprovacao = 'pendente';

  RETURN v_out;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_votos_pendentes() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_votos_pendentes() TO authenticated;

-- Painéis só de LEITURA: passam a aceitar o gestor. A lista é fechada; qualquer função fora dela continua negada a ele.
DO $patch$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace AND p.proname IN (
      'admin_embaixadores', 'admin_get_access_by_user', 'admin_get_access_detail', 'admin_get_access_stats',
      'admin_get_affinity_ecosystem', 'admin_get_audit_summary', 'admin_get_club_media_kit', 'admin_get_club_neighborhood_ranking',
      'admin_get_deletion_requests', 'admin_get_email_campaign_history', 'admin_get_email_segment', 'admin_get_executive_summary',
      'admin_get_geo_options', 'admin_get_global_bi_stats', 'admin_get_incomplete_profiles', 'admin_get_neighborhood_dominance',
      'admin_get_profile_completion', 'admin_get_share_summary', 'admin_get_socioeconomic_profile', 'admin_get_sympathy_votes',
      'admin_get_vote_sympathies', 'admin_get_votes_with_tracking', 'admin_get_whatsapp_contacts', 'admin_list_partner_requests',
      'admin_ranking_real')
  LOOP
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, '(public\.)?is_admin_or_master\s*\(', 'public.is_staff(', 'g');
    n := regexp_replace(n, 'role\s*=\s*''admin''(::text)?', 'role IN (''admin'', ''gestor'')', 'g');
    IF n = d AND position('is_staff' in d) = 0 AND position('''gestor''' in d) = 0 THEN
      RAISE EXCEPTION 'trava não reconhecida em %', r.proname;
    END IF;
    IF n <> d THEN EXECUTE n; END IF;
  END LOOP;
END $patch$;

DROP POLICY IF EXISTS "Gestor le cliques de parceiros" ON public.partner_clicks;
CREATE POLICY "Gestor le cliques de parceiros" ON public.partner_clicks FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
DROP POLICY IF EXISTS "Gestor le correcoes" ON public.club_corrections;
CREATE POLICY "Gestor le correcoes" ON public.club_corrections FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

NOTIFY pgrst, 'reload schema';
