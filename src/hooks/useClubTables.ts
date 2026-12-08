/**
 * [CAMINHO]: src/hooks/useClubTables.ts
 * [MÓDULO]: Competições do clube COM a tabela (função league-standings, só leitura), para a aba "Tabela".
 * Regra para qualquer campeonato do mundo: aparece toda competição em andamento do clube, com tabela, em mata-mata ou
 * ainda sem classificação publicada. Só amistoso fica de fora.
 * Só busca com a aba aberta; atualiza sozinho (5 min, ou 45 s com jogo rolando) e nunca com a tela escondida.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { onlyActiveCompetitions } from "@/lib/active-competitions";
import type { TableCompetition } from "@/lib/table-view";

export type ClubTables = {
  /** null = ainda carregando. */
  comps: TableCompetition[] | null;
  failed: boolean;
};

const FRIENDLY_RE = /friendl|amistos/i;

export function useClubTables(clubName: string | null | undefined, teamId: number, enabled: boolean): ClubTables {
  const [state, setState] = useState<{ teamId: number; comps: TableCompetition[] | null; failed: boolean }>({ teamId, comps: null, failed: false });
  const mine = state.teamId === teamId ? state : { teamId, comps: null, failed: false };
  const hasLive = !!mine.comps?.some((c) => !!c.liveMatch);

  useEffect(() => {
    if (!enabled || !clubName || !teamId) return;
    let alive = true;
    const load = async () => {
      try {
        const { data, error } = await supabase.functions.invoke("league-standings", { body: { clubName, teamId } });
        if (error || !data) throw error || new Error("sem dados");
        const comps = onlyActiveCompetitions(((data as any).competitions || []) as TableCompetition[])
          .filter((c) => (c.standings?.length ?? 0) > 0 || !FRIENDLY_RE.test(c.leagueName || ""))
          .sort((a, b) => {
            if (!!a.liveMatch !== !!b.liveMatch) return a.liveMatch ? -1 : 1;
            const at = a.nextMatch ? new Date(a.nextMatch.date).getTime() : Infinity;
            const bt = b.nextMatch ? new Date(b.nextMatch.date).getTime() : Infinity;
            return at - bt;
          });
        if (alive) setState({ teamId, comps, failed: false });
      } catch {
        // falha numa atualização mantém o que já está na tela
        if (alive) setState((p) => (p.teamId === teamId && p.comps ? p : { teamId, comps: null, failed: true }));
      }
    };
    void load();
    const id = setInterval(() => {
      if (!document.hidden) void load();
    }, hasLive ? 45_000 : 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, [enabled, clubName, teamId, hasLive]);

  return { comps: mine.comps, failed: mine.failed };
}
