-- Quando a lista de rivais do clube foi pesquisada pela IA pela última vez. Vazio = pesquisar de novo na próxima
-- visita (é assim que todas as listas antigas passam a receber os rivais fortes de outros estados).
ALTER TABLE public.clubes_cache ADD COLUMN IF NOT EXISTS rivais_pesquisados_em timestamptz;
NOTIFY pgrst, 'reload schema';
