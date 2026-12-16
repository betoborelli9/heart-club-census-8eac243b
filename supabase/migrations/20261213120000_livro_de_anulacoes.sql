-- LIVRO DE ANULAÇÕES (só admin/master enxerga)
-- Guarda quem teve o voto recusado, deletado ou o cadastro apagado por um administrador,
-- com os sinais que existiam na hora (IP, aparelho, cidade, indicação, quantos outros votos
-- tinham o mesmo IP/aparelho). Antes, "Deletar" e "Apagar torcedor" não deixavam rastro nenhum.
--
-- Como funciona: um gatilho (trigger) na tabela votos registra sozinho, em qualquer caminho:
--   * UPDATE para status_aprovacao = 'recusado'  -> acao 'recusado'
--   * DELETE feito por administrador              -> acao 'deletado'
--   * DELETE dentro de admin_delete_fan           -> acao 'torcedor_apagado'
-- NÃO registra: o próprio usuário refazendo o seu voto, votos fictícios, nem ações sem login
-- de admin (rotinas do sistema). Nunca registra o voto do próprio admin que está clicando
-- (os dados de controle do master ficam intocados).
-- O registro NUNCA impede a anulação: se algo falhar ao gravar, vira só um aviso no log.

CREATE TABLE IF NOT EXISTS public.votos_anulados (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  anulado_em        timestamptz NOT NULL DEFAULT now(),
  acao              text NOT NULL CHECK (acao IN ('recusado', 'deletado', 'torcedor_apagado')),
  admin_id          uuid,
  voto_id           uuid,
  user_id           uuid,
  email             text,
  nome              text,
  clube_nome        text,
  cidade            text,
  estado            text,
  pais              text,
  ip_address        text,
  fingerprint       text,
  device_model      text,
  voto_criado_em    timestamptz,
  motivo_suspicao   text,
  indicado_por_id   uuid,
  indicado_por_email text,
  indicado_por_nome text,
  outros_votos_mesmo_ip        integer NOT NULL DEFAULT 0,
  outros_votos_mesmo_aparelho  integer NOT NULL DEFAULT 0,
  observacao        text,
  dados_do_voto     jsonb
);

CREATE INDEX IF NOT EXISTS votos_anulados_email_idx       ON public.votos_anulados (lower(email));
CREATE INDEX IF NOT EXISTS votos_anulados_fingerprint_idx ON public.votos_anulados (fingerprint) WHERE fingerprint IS NOT NULL;
CREATE INDEX IF NOT EXISTS votos_anulados_ip_idx          ON public.votos_anulados (ip_address) WHERE ip_address IS NOT NULL;
CREATE INDEX IF NOT EXISTS votos_anulados_em_idx          ON public.votos_anulados (anulado_em DESC);

ALTER TABLE public.votos_anulados ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.votos_anulados FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.votos_anulados TO authenticated;

DROP POLICY IF EXISTS "Admin e master leem o livro de anulacoes" ON public.votos_anulados;
CREATE POLICY "Admin e master leem o livro de anulacoes"
  ON public.votos_anulados FOR SELECT TO authenticated
  USING (public.is_admin_or_master(auth.uid()));

-- Gatilho que grava no livro.
CREATE OR REPLACE FUNCTION public.trg_registrar_anulacao()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v        public.votos;
  acao_reg text;
  ator     uuid := auth.uid();
  nome_reg text;
  mail_reg text;
  ind_id   uuid;
  ind_mail text;
  ind_nome text;
  n_ip     integer := 0;
  n_fp     integer := 0;
BEGIN
  IF TG_OP = 'DELETE' THEN
    v := OLD;
    acao_reg := COALESCE(NULLIF(current_setting('app.anulacao_acao', true), ''), 'deletado');
  ELSE
    -- UPDATE: só interessa a virada para "recusado"
    IF NEW.status_aprovacao IS DISTINCT FROM 'recusado'
       OR OLD.status_aprovacao IS NOT DISTINCT FROM 'recusado' THEN
      RETURN NEW;
    END IF;
    v := NEW;
    acao_reg := 'recusado';
  END IF;

  BEGIN
    IF ator IS NOT NULL
       AND public.is_admin_or_master(ator)
       AND v.user_id IS DISTINCT FROM ator
       AND v.status_integridade IS DISTINCT FROM 'ficticio' THEN

      SELECT p.nome_exibicao INTO nome_reg FROM public.profiles p WHERE p.id = v.user_id;
      SELECT u.email INTO mail_reg FROM auth.users u WHERE u.id = v.user_id;
      mail_reg := COALESCE(NULLIF(v.email, ''), mail_reg);

      SELECT i.embaixador_id INTO ind_id
        FROM public.indicacoes i WHERE i.indicado_id = v.user_id LIMIT 1;
      IF ind_id IS NOT NULL THEN
        SELECT u.email INTO ind_mail FROM auth.users u WHERE u.id = ind_id;
        SELECT p.nome_exibicao INTO ind_nome FROM public.profiles p WHERE p.id = ind_id;
      END IF;

      IF COALESCE(v.ip_address, '') <> '' THEN
        SELECT count(*) INTO n_ip FROM public.votos o
          WHERE o.ip_address = v.ip_address AND o.id <> v.id;
      END IF;
      IF COALESCE(v.fingerprint, '') <> '' THEN
        SELECT count(*) INTO n_fp FROM public.votos o
          WHERE o.fingerprint = v.fingerprint AND o.id <> v.id;
      END IF;

      INSERT INTO public.votos_anulados (
        acao, admin_id, voto_id, user_id, email, nome, clube_nome, cidade, estado, pais,
        ip_address, fingerprint, device_model, voto_criado_em, motivo_suspicao,
        indicado_por_id, indicado_por_email, indicado_por_nome,
        outros_votos_mesmo_ip, outros_votos_mesmo_aparelho, dados_do_voto
      ) VALUES (
        acao_reg, ator, v.id, v.user_id, mail_reg, nome_reg, v.clube_nome, v.cidade, v.estado, v.pais,
        v.ip_address, v.fingerprint, v.device_model, v.created_at, v.motivo_suspicao,
        ind_id, ind_mail, ind_nome,
        n_ip, n_fp, to_jsonb(v)
      );
    END IF;
  EXCEPTION WHEN OTHERS THEN
    -- o livro nunca pode travar uma anulação
    RAISE WARNING 'livro de anulacoes: %', SQLERRM;
  END;

  IF TG_OP = 'DELETE' THEN RETURN OLD; END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_registrar_anulacao() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS votos_registrar_exclusao ON public.votos;
CREATE TRIGGER votos_registrar_exclusao
  BEFORE DELETE ON public.votos
  FOR EACH ROW EXECUTE FUNCTION public.trg_registrar_anulacao();

DROP TRIGGER IF EXISTS votos_registrar_recusa ON public.votos;
CREATE TRIGGER votos_registrar_recusa
  AFTER UPDATE OF status_aprovacao ON public.votos
  FOR EACH ROW EXECUTE FUNCTION public.trg_registrar_anulacao();

-- Apagar torcedor por completo: igual à versão anterior, só avisa o gatilho de que a ação é
-- "torcedor_apagado" (a linha nova é a do set_config).
CREATE OR REPLACE FUNCTION public.admin_delete_fan(p_user_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  n_votos int := 0;
  n_acessos int := 0;
  email_alvo text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_master(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'torcedor não informado' USING ERRCODE = '22023';
  END IF;
  IF p_user_id = auth.uid() OR public.is_admin_or_master(p_user_id) THEN
    RAISE EXCEPTION 'conta de administrador não pode ser apagada' USING ERRCODE = '42501';
  END IF;

  SELECT email INTO email_alvo FROM auth.users WHERE id = p_user_id;
  IF email_alvo IS NULL AND NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = p_user_id) THEN
    RAISE EXCEPTION 'torcedor não encontrado' USING ERRCODE = 'P0002';
  END IF;

  -- avisa o livro de anulações que esta exclusão é "torcedor apagado" (vale só nesta transação)
  PERFORM set_config('app.anulacao_acao', 'torcedor_apagado', true);

  -- votos (e o rastro de IP/aparelho deles) + lixeira de votos
  DELETE FROM public.votos_tracking WHERE voto_id IN (SELECT id FROM public.votos WHERE user_id = p_user_id);
  DELETE FROM public.votos WHERE user_id = p_user_id;
  GET DIAGNOSTICS n_votos = ROW_COUNT;
  DELETE FROM public.votos_lixeira WHERE user_id = p_user_id;

  -- histórico e atividade
  DELETE FROM public.access_log WHERE user_id = p_user_id;
  GET DIAGNOSTICS n_acessos = ROW_COUNT;
  DELETE FROM public.share_events WHERE user_id = p_user_id;
  DELETE FROM public.partner_clicks WHERE user_id = p_user_id;
  DELETE FROM public.club_corrections WHERE user_id = p_user_id;
  DELETE FROM public.user_feedback WHERE user_id = p_user_id;
  DELETE FROM public.indicacoes WHERE embaixador_id = p_user_id OR indicado_id = p_user_id;

  -- referências que não podem sumir com a linha (quem sugeriu/validou cores): fica sem autor
  UPDATE public.club_colors SET suggested_by = NULL WHERE suggested_by = p_user_id;
  UPDATE public.club_colors SET validated_by = NULL WHERE validated_by = p_user_id;

  -- a conta: apaga o login e, em cascata, perfil, avisos, assinaturas push, nível de embaixador e pedido de parceiro
  DELETE FROM auth.users WHERE id = p_user_id;

  RETURN jsonb_build_object('ok', true, 'votos_apagados', n_votos, 'acessos_apagados', n_acessos);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_delete_fan(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_delete_fan(uuid) TO authenticated;

NOTIFY pgrst, 'reload schema';
