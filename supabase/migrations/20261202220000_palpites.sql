-- PALPITE DO PRÓXIMO JOGO (visual novo, Painel): o torcedor toca em quem vence (casa / empate / fora). 1 palpite por jogo, sem trocar.
-- Só depois de palpitar ele vê o que a torcida acha (percentual). Nunca se chama "aposta": é só brincadeira de torcedor.
-- Tabela nova: não mexe em nada que já existe.
CREATE TABLE IF NOT EXISTS public.palpites (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  fixture_id bigint NOT NULL,
  pick text NOT NULL CHECK (pick IN ('home', 'draw', 'away')),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, fixture_id)
);

CREATE INDEX IF NOT EXISTS idx_palpites_fixture ON public.palpites (fixture_id);

ALTER TABLE public.palpites ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "palpites: ler o proprio" ON public.palpites;
CREATE POLICY "palpites: ler o proprio" ON public.palpites FOR SELECT TO authenticated USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "palpites: gravar o proprio" ON public.palpites;
CREATE POLICY "palpites: gravar o proprio" ON public.palpites FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

-- Resultado da torcida: SÓ para quem já palpitou naquele jogo (senão devolve nulo). Conta tudo, sem mostrar quem votou em quê.
CREATE OR REPLACE FUNCTION public.palpites_resultado(p_fixture bigint)
RETURNS json
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT CASE
    WHEN auth.uid() IS NULL THEN NULL
    WHEN NOT EXISTS (SELECT 1 FROM public.palpites WHERE user_id = auth.uid() AND fixture_id = p_fixture) THEN NULL
    ELSE (
      SELECT json_build_object(
        'home', COUNT(*) FILTER (WHERE pick = 'home'),
        'draw', COUNT(*) FILTER (WHERE pick = 'draw'),
        'away', COUNT(*) FILTER (WHERE pick = 'away'),
        'total', COUNT(*),
        'mine', (SELECT pick FROM public.palpites WHERE user_id = auth.uid() AND fixture_id = p_fixture)
      )
      FROM public.palpites WHERE fixture_id = p_fixture
    )
  END;
$$;
REVOKE ALL ON FUNCTION public.palpites_resultado(bigint) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.palpites_resultado(bigint) TO authenticated;
NOTIFY pgrst, 'reload schema';
