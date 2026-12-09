/**
 * Lê fixtures do time-do-coração do usuário a partir de team_fixtures_cache.
 * Não chama API-Football: depende apenas do cache populado pelo cron `fixtures-sync`.
 * Isolado: não modifica nada do dashboard existente.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type Fixture = {
  id: number;
  date: string;
  status: string;
  venue?: string;
  league: { id: number; name: string; logo: string; round: string };
  home: { id: number; name: string; logo: string };
  away: { id: number; name: string; logo: string };
  goals?: { home: number | null; away: number | null };
};

export type FixturePayload = {
  next?: Fixture[];
  lineups?: Record<string, { ready: boolean; data?: any[] }>;
  live_state?: Record<string, { status: string; goalsHome: number; goalsAway: number; elapsed?: number | null; finished: boolean }>;
};

/** Clube visto pela primeira vez: a agenda dele é gravada alguns segundos depois (pela tabela). Releituras só no nosso banco. */
const RETRY_MS = [3000, 6000, 12000];

type FixtureState = { key: string; teamId: number | null; payload: FixturePayload | null; loading: boolean };

export function useHeartClubFixture(userId?: string, teamIdOverride?: number | null) {
  const key = teamIdOverride ? `time:${teamIdOverride}` : userId ? `torcedor:${userId}` : "";
  const [state, setState] = useState<FixtureState>({ key, teamId: null, payload: null, loading: !!key });
  // Trocou o clube: o que é do anterior não aparece nem por um instante.
  const { teamId, payload, loading } = state.key === key ? state : { teamId: teamIdOverride || null, payload: null, loading: !!key };

  useEffect(() => {
    if (!key) return;
    let active = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const put = (next: Omit<FixtureState, "key">) => active && setState({ key, ...next });

    const read = async (tid: number, attempt: number) => {
      const { data: row } = await supabase
        .from("team_fixtures_cache").select("payload").eq("team_id", tid).maybeSingle();
      if (!active) return;
      const found = (row as any)?.payload || null;
      const waiting = !found && attempt < RETRY_MS.length;
      put({ teamId: tid, payload: found, loading: waiting });
      if (waiting) timer = setTimeout(() => void read(tid, attempt + 1), RETRY_MS[attempt]);
    };

    void (async () => {
      // Override: clube consultado (Master) ou simpatia; sem override, o time do voto do torcedor.
      let tid = teamIdOverride || null;
      if (!tid) {
        const { data: prof } = await supabase
          .from("profiles").select("time_do_coracao_id").eq("id", userId!).maybeSingle();
        tid = (prof as any)?.time_do_coracao_id || null;
      }
      if (!active) return;
      if (!tid) { put({ teamId: null, payload: null, loading: false }); return; }
      put({ teamId: tid, payload: null, loading: true });
      await read(tid, 0);
    })();

    return () => { active = false; if (timer) clearTimeout(timer); };
  }, [key, userId, teamIdOverride]);

  useEffect(() => {
    if (!teamId) return;
    const ch = supabase.channel(`fx-${teamId}`)
      .on("postgres_changes",
        { event: "*", schema: "public", table: "team_fixtures_cache", filter: `team_id=eq.${teamId}` },
        (p: any) => setState((s) => (s.teamId === teamId ? { ...s, payload: p.new?.payload || null, loading: false } : s)))
      .subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [teamId]);

  const LIVE_STATUSES = new Set(["1H", "2H", "HT", "ET", "BT", "P", "LIVE"]);
  const next = (payload?.next || [])
    .filter((f) => !payload?.live_state?.[f.id]?.finished)
    // Blindagem contra cache atrasado do cron: nunca mostra como "próximo
    // jogo" uma partida cujo horário já passou e que não está ao vivo agora
    // (senão a contagem regressiva trava em 00:00:00 até o cache atualizar).
    .filter((f) => {
      const status = payload?.live_state?.[f.id]?.status || f.status;
      if (LIVE_STATUSES.has(status)) return true;
      return new Date(f.date).getTime() > Date.now();
    })
    .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const upcoming = next[0] || null;
  const liveState = upcoming ? payload?.live_state?.[upcoming.id] : null;
  const lineups = upcoming ? payload?.lineups?.[upcoming.id] : null;

  return { teamId, payload, upcoming, liveState, lineups, loading };
}
