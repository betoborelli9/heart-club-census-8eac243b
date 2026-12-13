-- Link do e-mail mais curto (13/12/2026).
-- Até hoje a escolha do time (clube + simpatias) viajava dentro do link do e-mail (?pv=...), deixando o
-- endereço enorme (centenas de caracteres) — link grande pesa contra no filtro de spam do Gmail/Hotmail.
-- Agora a escolha fica guardada aqui, junto do token, e o link leva só o token.
-- A tabela continua só para a função de servidor (RLS bloqueia anon/authenticated; nada muda nisso).
-- Links antigos (já enviados, com ?pv=) continuam funcionando: o site ainda lê o ?pv= quando ele existe.

ALTER TABLE public.auth_tokens
  ADD COLUMN IF NOT EXISTS pv text;

NOTIFY pgrst, 'reload schema';
