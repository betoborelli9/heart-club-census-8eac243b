-- LOCAIS DIGITADOS (23/12/2026, pedido do Beto): cidade ou bairro fora da lista é conferido sozinho pelo robô conferir-local;
-- só o que ele não achar vai para o Admin corrigir. Só ACRESCENTA colunas; nenhuma resposta existente é alterada.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS cidade_digitada boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS bairro_digitado boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS local_status text CHECK (local_status IN ('pendente', 'automatico', 'conferir', 'corrigido')),
  ADD COLUMN IF NOT EXISTS local_tentativas integer NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS local_conferido_em timestamptz;
CREATE INDEX IF NOT EXISTS profiles_local_status_idx ON public.profiles (local_status) WHERE local_status IN ('pendente', 'conferir');

-- Lista do Admin (dono e gestor): contagem do robô e o que ele não achou.
CREATE OR REPLACE FUNCTION public.admin_get_locais_digitados()
RETURNS json LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $function$
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Access denied: admin role required'; END IF;
  RETURN json_build_object(
    'pesquisando', (SELECT count(*) FROM public.profiles WHERE local_status = 'pendente'),
    'automaticos', (SELECT count(*) FROM public.profiles WHERE local_status = 'automatico'),
    'conferir', (SELECT COALESCE(json_agg(json_build_object(
        'user_id', p.id, 'nome', COALESCE(NULLIF(trim(p.nome_exibicao), ''), 'Torcedor'), 'cidade', p.cidade, 'estado', p.estado, 'pais', p.pais,
        'bairro', p.bairro, 'cidade_digitada', p.cidade_digitada, 'bairro_digitado', p.bairro_digitado) ORDER BY p.local_conferido_em), '[]'::json)
      FROM public.profiles p WHERE p.local_status = 'conferir'));
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_get_locais_digitados() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_locais_digitados() TO authenticated;

-- Correção: só mexe em cidade, estado, país e bairro de quem está na lista. O voto em si não muda.
CREATE OR REPLACE FUNCTION public.admin_corrigir_local(p_user uuid, p_cidade text, p_estado text, p_pais text, p_bairro text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $function$
DECLARE
  v_cidade text := left(NULLIF(trim(p_cidade), ''), 60);
  v_estado text := left(COALESCE(trim(p_estado), ''), 60);
  v_pais text := left(COALESCE(NULLIF(trim(p_pais), ''), 'Brasil'), 60);
  v_bairro text := left(NULLIF(trim(p_bairro), ''), 60);
BEGIN
  IF NOT public.is_staff(auth.uid()) THEN RAISE EXCEPTION 'Access denied: admin role required'; END IF;
  IF v_cidade IS NULL THEN RAISE EXCEPTION 'Informe a cidade'; END IF;
  UPDATE public.profiles SET cidade = v_cidade, estado = v_estado, pais = v_pais, bairro = v_bairro,
    cidade_digitada = false, bairro_digitado = false, local_status = 'corrigido', local_conferido_em = now()
  WHERE id = p_user AND local_status = 'conferir';
  IF NOT FOUND THEN RAISE EXCEPTION 'Este item já foi resolvido'; END IF;
  UPDATE public.votos SET cidade = v_cidade, estado = v_estado, pais = v_pais, bairro = v_bairro
  WHERE user_id = p_user AND is_original_vote = true;
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_corrigir_local(uuid, text, text, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_corrigir_local(uuid, text, text, text, text) TO authenticated;

-- De 15 em 15 min, e só chama o robô quando há algo na fila (não incha os registros do banco).
SELECT cron.schedule('conferir-local-15min', '*/15 * * * *', $cron$
  SELECT net.http_post(
    url := 'https://tmttlchkqjtbusfdwyrx.supabase.co/functions/v1/conferir-local',
    headers := '{"Content-Type":"application/json"}'::jsonb,
    body := '{}'::jsonb,
    timeout_milliseconds := 5000)
  WHERE EXISTS (SELECT 1 FROM public.profiles WHERE local_status = 'pendente'
    AND (local_conferido_em IS NULL OR local_conferido_em < now() - interval '3 hours'));
$cron$);
