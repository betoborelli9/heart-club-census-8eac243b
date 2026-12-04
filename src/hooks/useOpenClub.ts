/**
 * [CAMINHO]: src/hooks/useOpenClub.ts
 * [MÓDULO]: Abrir a Página do clube a partir de um nome (busca do topo, "Seus clubes", "Perfil do clube", tabela).
 * Mostra "carregando" enquanto descobre o campeonato do clube; se não achar, devolve a mensagem para a tela.
 */
import { useCallback, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { clubPagePath } from "@/lib/open-club";

export function useOpenClub() {
  const navigate = useNavigate();
  const { t } = useTranslationApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const openClub = useCallback(
    async (c: { name: string; api_id?: number | string | null }, tab = "jogos"): Promise<boolean> => {
      setBusy(c.name);
      setMsg(null);
      try {
        const id = c.api_id != null && Number(c.api_id) > 0 ? Number(c.api_id) : null;
        const path = await clubPagePath({ name: c.name, api_id: id }, tab);
        if (path) {
          navigate(path);
          return true;
        }
        setMsg(t("hc_shell.search_none"));
        return false;
      } catch {
        setMsg(t("hc_shell.search_none"));
        return false;
      } finally {
        setBusy(null);
      }
    },
    [navigate, t],
  );

  return { openClub, busy, msg, clearMsg: () => setMsg(null) };
}
