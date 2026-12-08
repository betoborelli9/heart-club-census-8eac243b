-- Os pedidos de correção só podem ser gravados pela função apply-club-correction (que confere o clube do coração).
-- Com a regra antiga, um torcedor podia gravar direto no banco um pedido em nome de QUALQUER clube e jogá-lo
-- na fila do administrador. O app nunca gravou nessa tabela pelo navegador.
DROP POLICY IF EXISTS "Users can insert own corrections" ON public.club_corrections;
