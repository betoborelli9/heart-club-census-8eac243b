-- Total de votos do censo para o painel do Master (só admin/master; torcedor continua sem ver números).
-- Mesma regra do censo (censo_mostra_numeros): voto original e aprovado. Somente leitura.
CREATE OR REPLACE FUNCTION public.admin_total_votos()
RETURNS jsonb
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path TO 'public', 'pg_temp'
AS $function$
BEGIN
  IF auth.uid() IS NULL OR NOT public.is_admin_or_master(auth.uid()) THEN
    RAISE EXCEPTION 'acesso restrito' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT jsonb_build_object(
      'total', count(*),
      'hoje', count(*) FILTER (WHERE (created_at AT TIME ZONE 'America/Sao_Paulo')::date = (now() AT TIME ZONE 'America/Sao_Paulo')::date),
      'sete_dias', count(*) FILTER (WHERE created_at >= now() - interval '7 days'),
      'clubes', count(DISTINCT clube_nome)
    )
    FROM public.votos
    WHERE is_original_vote = true AND status_aprovacao = 'aprovado'
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_total_votos() FROM public, anon;
GRANT EXECUTE ON FUNCTION public.admin_total_votos() TO authenticated;
