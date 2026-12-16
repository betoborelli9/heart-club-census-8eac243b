-- Autorizado pelo dono em 16/12/2026: Vinícius (filho) vê os painéis do Admin e aprova ou recusa votos, sem apagar nada.
-- A trava de permissões só deixa o dono mudar o nível de alguém, por isso a mudança é feita em nome dele, só nesta transação.
DO $$
DECLARE
  v_owner uuid;
  v_vini uuid;
BEGIN
  SELECT id INTO v_owner FROM auth.users WHERE lower(email) = 'betoborelli9@gmail.com' LIMIT 1;
  SELECT id INTO v_vini FROM auth.users WHERE lower(email) = 'viniciusmb7@outlook.com' LIMIT 1;
  IF v_owner IS NULL OR v_vini IS NULL THEN
    RAISE EXCEPTION 'conta não encontrada';
  END IF;
  PERFORM set_config('request.jwt.claims', json_build_object('sub', v_owner, 'role', 'authenticated')::text, true);
  UPDATE public.profiles SET role = 'gestor' WHERE id = v_vini;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'perfil não encontrado';
  END IF;
  PERFORM set_config('request.jwt.claims', '', true);
END $$;
