-- PLANILHA DE APAGADOS E RESETADOS + avisos de contas em modo "só ver" para o gestor.
-- Depende de 20261213120000 (livro de anulações) e 20261216120000 (is_staff).

ALTER TABLE public.votos_anulados ADD COLUMN IF NOT EXISTS quantidade integer NOT NULL DEFAULT 1;
ALTER TABLE public.votos_anulados DROP CONSTRAINT IF EXISTS votos_anulados_acao_check;
ALTER TABLE public.votos_anulados ADD CONSTRAINT votos_anulados_acao_check
  CHECK (acao IN ('recusado', 'deletado', 'torcedor_apagado', 'cadastro_anonimizado', 'reset_meu_voto', 'reset_ficticios'));

DROP POLICY IF EXISTS "Admin e master leem o livro de anulacoes" ON public.votos_anulados;
CREATE POLICY "Admin e master leem o livro de anulacoes"
  ON public.votos_anulados FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

-- Recusas feitas pelo gestor também entram no livro; torcedor sem voto apagado e cadastro anonimizado idem.
DO $patch$
DECLARE d text; n text;
BEGIN
  d := pg_get_functiondef('public.trg_registrar_anulacao()'::regprocedure);
  n := replace(d, 'public.is_admin_or_master(ator)', 'public.is_staff(ator)');
  IF n <> d THEN EXECUTE n; ELSIF position('is_staff' in d) = 0 THEN RAISE EXCEPTION 'não achei a trava do livro'; END IF;

  d := pg_get_functiondef('public.admin_delete_fan(uuid)'::regprocedure);
  IF position('sem voto' in d) = 0 THEN
    n := replace(d, 'DELETE FROM auth.users WHERE id = p_user_id;',
      $ins$IF n_votos = 0 THEN -- torcedor sem voto também fica na planilha
    INSERT INTO public.votos_anulados (acao, admin_id, user_id, email, nome)
    SELECT 'torcedor_apagado', auth.uid(), p_user_id, email_alvo, (SELECT nome_exibicao FROM public.profiles WHERE id = p_user_id);
  END IF;
  DELETE FROM auth.users WHERE id = p_user_id;$ins$);
    IF n = d THEN RAISE EXCEPTION 'não achei onde registrar o torcedor sem voto'; END IF;
    EXECUTE n;
  END IF;

  -- anonimização é pedido de exclusão de dados (LGPD): registra o fato SEM nome, e-mail, IP ou aparelho
  d := pg_get_functiondef('public.admin_anonymize_user(uuid)'::regprocedure);
  IF position('votos_anulados' in d) = 0 THEN
    n := replace(d, 'UPDATE public.profiles',
      $ins$UPDATE public.votos_anulados
     SET email = NULL, nome = NULL, ip_address = NULL, fingerprint = NULL, device_model = NULL, dados_do_voto = NULL
   WHERE user_id = p_user_id;
  INSERT INTO public.votos_anulados (acao, admin_id, user_id, clube_nome, cidade, estado, pais)
  SELECT 'cadastro_anonimizado', auth.uid(), p_user_id, v.clube_nome, v.cidade, v.estado, v.pais
    FROM (SELECT p_user_id AS id) x LEFT JOIN public.votos v ON v.user_id = x.id
   WHERE x.id IS NOT NULL
   ORDER BY v.created_at LIMIT 1;

  UPDATE public.profiles$ins$);
    IF n = d THEN RAISE EXCEPTION 'não achei onde registrar a anonimização'; END IF;
    EXECUTE n;
  END IF;
END $patch$;

-- Resets: o próprio voto do admin refeito ("Resetar meu voto") e os votos fictícios apagados em lote (uma linha por lote).
CREATE OR REPLACE FUNCTION public.trg_registrar_reset()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  ator uuid := auth.uid();
BEGIN
  BEGIN
    IF ator IS NOT NULL AND public.is_staff(ator) THEN
      INSERT INTO public.votos_anulados (acao, admin_id, user_id, email, nome, clube_nome, quantidade)
      SELECT 'reset_meu_voto', ator, ator, (SELECT u.email FROM auth.users u WHERE u.id = ator),
             (SELECT p.nome_exibicao FROM public.profiles p WHERE p.id = ator), string_agg(a.clube_nome, ', '), count(*)
        FROM apagados a
       WHERE a.user_id = ator AND a.status_integridade IS DISTINCT FROM 'ficticio'
      HAVING count(*) > 0;

      INSERT INTO public.votos_anulados (acao, admin_id, quantidade)
      SELECT 'reset_ficticios', ator, count(*) FROM apagados a WHERE a.status_integridade = 'ficticio' HAVING count(*) > 0;
    END IF;
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'planilha de resets: %', SQLERRM;
  END;
  RETURN NULL;
END;
$$;
REVOKE ALL ON FUNCTION public.trg_registrar_reset() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS votos_registrar_reset ON public.votos;
CREATE TRIGGER votos_registrar_reset
  AFTER DELETE ON public.votos
  REFERENCING OLD TABLE AS apagados
  FOR EACH STATEMENT EXECUTE FUNCTION public.trg_registrar_reset();

CREATE OR REPLACE FUNCTION public.admin_planilha_apagados()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;
  RETURN (
    SELECT COALESCE(json_agg(json_build_object(
             'id', a.id, 'quando', a.anulado_em, 'acao', a.acao, 'quantidade', a.quantidade,
             'quem', COALESCE(p.nome_exibicao, u.email), 'nome', a.nome, 'email', a.email, 'clube', a.clube_nome,
             'cidade', a.cidade, 'estado', a.estado,
             'mesmo_ip', a.outros_votos_mesmo_ip, 'mesmo_aparelho', a.outros_votos_mesmo_aparelho
           ) ORDER BY a.anulado_em DESC), '[]'::json)
      FROM public.votos_anulados a
      LEFT JOIN public.profiles p ON p.id = a.admin_id
      LEFT JOIN auth.users u ON u.id = a.admin_id
  );
END;
$$;
REVOKE ALL ON FUNCTION public.admin_planilha_apagados() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_planilha_apagados() TO authenticated;

-- "Já paguei": antes ficava só no aparelho de quem tocava. No banco, o gestor vê que está pago e ninguém paga duas vezes.
CREATE TABLE IF NOT EXISTS public.master_pagamentos (
  servico  text NOT NULL,
  ciclo    date NOT NULL,
  pago_em  timestamptz NOT NULL DEFAULT now(),
  pago_por uuid,
  PRIMARY KEY (servico, ciclo)
);
ALTER TABLE public.master_pagamentos ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.master_pagamentos FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.admin_marcar_pago(p_servico text, p_ciclo date)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_master(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;
  INSERT INTO public.master_pagamentos (servico, ciclo, pago_por) VALUES (p_servico, p_ciclo, auth.uid())
  ON CONFLICT (servico, ciclo) DO NOTHING;
END;
$$;
REVOKE ALL ON FUNCTION public.admin_marcar_pago(text, date) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_marcar_pago(text, date) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_pagamentos_feitos()
RETURNS json
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_staff(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;
  RETURN (SELECT COALESCE(json_agg(json_build_object('servico', servico, 'ciclo', ciclo)), '[]'::json) FROM public.master_pagamentos);
END;
$$;
REVOKE ALL ON FUNCTION public.admin_pagamentos_feitos() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_pagamentos_feitos() TO authenticated;

-- Avisos do Início: o gestor passa a LER. Pagar, "Já paguei", "Já vi" e "Limpar agora" continuam só do dono.
DO $patch$
DECLARE r record; d text; n text;
BEGIN
  FOR r IN
    SELECT p.oid, p.proname FROM pg_proc p
    WHERE p.pronamespace = 'public'::regnamespace
      AND p.proname IN ('admin_total_votos', 'admin_get_api_health', 'admin_get_lovable_alerts', 'admin_get_db_health')
  LOOP
    d := pg_get_functiondef(r.oid);
    n := regexp_replace(d, '(public\.)?is_admin_or_master\s*\(', 'public.is_staff(', 'g');
    IF n = d AND position('is_staff' in d) = 0 THEN RAISE EXCEPTION 'trava não reconhecida em %', r.proname; END IF;
    IF n <> d THEN EXECUTE n; END IF;
  END LOOP;

  FOR r IN SELECT p.oid FROM pg_proc p WHERE p.pronamespace = 'public'::regnamespace AND p.proname = 'master_funil_diario'
  LOOP
    d := pg_get_functiondef(r.oid);
    IF position('is_staff' in d) = 0 THEN
      n := regexp_replace(d, '(lower\(coalesce\(auth\.jwt\(\) ->> ''email'', ''''\)\) = ''betoborelli9@gmail\.com'')', '(\1 OR public.is_staff(auth.uid()))', 'gi');
      IF n = d THEN RAISE EXCEPTION 'trava não reconhecida no funil'; END IF;
      EXECUTE n;
    END IF;
  END LOOP;
END $patch$;

NOTIFY pgrst, 'reload schema';
