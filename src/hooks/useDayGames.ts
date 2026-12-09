/**
 * [CAMINHO]: src/hooks/useDayGames.ts
 * [MÓDULO]: Dados da aba "Jogos", sempre do CLUBE EM EXIBIÇÃO (coração do torcedor ou o que ele consultou):
 *  • useClubCompetitions(clube) → os campeonatos em que o clube está jogando (league-standings, já guardado em cache)
 *  • useCompetitionGames(ligas)  → os jogos desses campeonatos numa janela de dias, lidos do nosso banco
 *    (league_fixtures — o servidor busca o mundo todo; nenhum torcedor consulta a API de jogos).
 * Nada de campeonato ou time que não tenha relação com o clube.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export type DayGame = {
  fixture_id: number;
  league_id: number;
  league_name: string | null;
  league_logo: string | null;
  country: string | null;
  season: number | null;
  round: string | null;
  kickoff: string;
  status: string;
  elapsed: number | null;
  extra: number | null;
  home_id: number | null;
  home_name: string | null;
  home_logo: string | null;
  away_id: number | null;
  away_name: string | null;
  away_logo: string | null;
  goals_home: number | null;
  goals_away: number | null;
  updated_at: string;
};

export type Competition = { leagueId: number; leagueName: string; leagueLogo: string | null; country: string | null; season: number };
export type ClubTeam = { id: number; name: string; logo: string | null };

export const LIVE_STATUSES = new Set(["1H", "2H", "ET", "LIVE", "HT", "BT", "P"]);

const COLS =
  "fixture_id, league_id, league_name, league_logo, country, season, round, kickoff, status, elapsed, extra, home_id, home_name, home_logo, away_id, away_name, away_logo, goals_home, goals_away, updated_at";

const COMP_CACHE = new Map<string, { at: number; team: ClubTeam | null; competitions: Competition[] }>();
const COMP_TTL = 5 * 60 * 1000;
/** Só para testes: limpa o cache em memória dos campeonatos por clube. */
export const clearCompetitionsCache = () => COMP_CACHE.clear();

type ClubComps = { team: ClubTeam | null; competitions: Competition[] };

/** Campeonatos de um clube (função league-standings, só leitura), com cache de 5 min em memória. */
export async function fetchClubCompetitions(clubName: string, teamId?: number | null): Promise<ClubComps> {
  const cacheKey = `${clubName}|${teamId ?? ""}`;
  const hit = COMP_CACHE.get(cacheKey);
  if (hit && Date.now() - hit.at < COMP_TTL) return { team: hit.team, competitions: hit.competitions };
  const { data, error } = await supabase.functions.invoke("league-standings", { body: teamId ? { clubName, teamId } : { clubName } });
  if (error || !data) throw error || new Error("sem dados");
  const t: ClubTeam | null = (data as any).team ? { id: (data as any).team.id, name: (data as any).team.name, logo: (data as any).team.logo ?? null } : null;
  const comps: Competition[] = (((data as any).competitions || []) as any[]).map((c) => ({
    leagueId: c.leagueId,
    leagueName: c.leagueName,
    leagueLogo: c.leagueLogo ?? null,
    country: c.country ?? null,
    season: c.season,
  }));
  COMP_CACHE.set(cacheKey, { at: Date.now(), team: t, competitions: comps });
  return { team: t, competitions: comps };
}

export function useClubCompetitions(clubName: string | null, teamId?: number | null) {
  const [team, setTeam] = useState<ClubTeam | null>(null);
  const [competitions, setCompetitions] = useState<Competition[]>([]);
  const [loading, setLoading] = useState(!!clubName);
  const [failed, setFailed] = useState(false);
  const key = `${clubName ?? ""}|${teamId ?? ""}`;
  const [loadedKey, setLoadedKey] = useState("");

  useEffect(() => {
    let alive = true;
    if (!clubName) {
      setTeam(null);
      setCompetitions([]);
      setLoading(false);
      setFailed(false);
      return;
    }
    setLoading(true);
    setFailed(false);
    fetchClubCompetitions(clubName, teamId).then(
      (r) => {
        if (!alive) return;
        setTeam(r.team);
        setCompetitions(r.competitions);
        setLoadedKey(key);
        setLoading(false);
      },
      () => {
        if (!alive) return;
        setTeam(null);
        setCompetitions([]);
        setLoadedKey(key);
        setFailed(true);
        setLoading(false);
      },
    );
    return () => {
      alive = false;
    };
  }, [clubName, teamId]);

  // Trocou o clube: os campeonatos do anterior não aparecem enquanto o novo carrega.
  if (clubName && loadedKey !== key) return { team: null, competitions: [] as Competition[], loading: true, failed: false };
  return { team, competitions, loading, failed };
}

/** Campeonatos de vários clubes de uma vez (as simpatias do torcedor). Clube que falhar fica de fora, sem travar a tela. */
export function useClubsCompetitions(names: string[]) {
  const [byName, setByName] = useState<Record<string, ClubComps>>({});
  const key = names.join("|");
  useEffect(() => {
    let alive = true;
    if (!key) {
      setByName({});
      return;
    }
    void Promise.all(key.split("|").map((n) => fetchClubCompetitions(n).then((r) => [n, r] as const, () => null))).then((list) => {
      if (!alive) return;
      const m: Record<string, ClubComps> = {};
      for (const it of list) if (it) m[it[0]] = it[1];
      setByName(m);
    });
    return () => {
      alive = false;
    };
  }, [key]);
  return byName;
}

/** Jogos dos campeonatos do clube numa janela [from, to) — padrão: de 4 dias atrás a 9 dias à frente (a troca de dia é só filtro). */
export function useCompetitionGames(leagueIds: number[], range?: { from: number; to: number }) {
  const [games, setGames] = useState<DayGame[]>([]);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const seq = useRef(0);
  const key = [...leagueIds].sort((a, b) => a - b).join(",");
  const rFrom = range?.from ?? null;
  const rTo = range?.to ?? null;
  // de qual semana são os jogos em mãos: trocar de semana deixa "pending" até chegar a nova
  const wantKey = `${rFrom}|${rTo}`; // só a troca de SEMANA conta (campeonatos chegando aos poucos não piscam a lista)
  const [loadedKey, setLoadedKey] = useState<string | null>(null);

  const load = useCallback(
    async (silent = false) => {
      const my = ++seq.current;
      if (!key) {
        setGames([]);
        setLoading(false);
        return;
      }
      if (!silent) setLoading(true);
      try {
        const from = new Date(rFrom ?? Date.now() - 4 * 24 * 3600 * 1000).toISOString();
        const to = new Date(rTo ?? Date.now() + 9 * 24 * 3600 * 1000).toISOString();
        const { data, error } = await (supabase as any)
          .from("league_fixtures")
          .select(COLS)
          .in("league_id", key.split(",").map(Number))
          .gte("kickoff", from)
          .lt("kickoff", to)
          .order("kickoff", { ascending: true })
          .limit(2000);
        if (my !== seq.current) return;
        if (error) throw error;
        setGames((data || []) as DayGame[]);
        setLoadedKey(`${rFrom}|${rTo}`);
        setFailed(false);
      } catch {
        if (my === seq.current) setFailed(true);
      } finally {
        if (my === seq.current) setLoading(false);
      }
    },
    [key, rFrom, rTo],
  );

  useEffect(() => {
    void load(false);
  }, [load]);

  return { games, loading, failed, pending: !!key && loadedKey !== wantKey, reload: () => load(true), reloadLoud: () => load(false) };
}

/** Jogos futuros guardados na agenda do time (team_fixtures_cache.payload.next), no formato da aba Jogos. */
export function teamCacheGames(payload: any, now: number): DayGame[] {
  const live = payload?.live_state || {};
  return ((payload?.next || []) as any[])
    .filter((f) => f?.id && f.date && !live[f.id]?.finished && (new Date(f.date).getTime() > now || LIVE_STATUSES.has(live[f.id]?.status || f.status)))
    .map((f) => ({
      fixture_id: f.id,
      league_id: f.league?.id ?? 0,
      league_name: f.league?.name ?? null,
      league_logo: f.league?.logo ?? null,
      country: null,
      season: f.league?.season ?? new Date(f.date).getFullYear(),
      round: f.league?.round ?? null,
      kickoff: f.date,
      status: live[f.id]?.status || f.status || "NS",
      elapsed: live[f.id]?.elapsed ?? null,
      extra: null,
      home_id: f.home?.id ?? null,
      home_name: f.home?.name ?? null,
      home_logo: f.home?.logo ?? null,
      away_id: f.away?.id ?? null,
      away_name: f.away?.name ?? null,
      away_logo: f.away?.logo ?? null,
      goals_home: live[f.id]?.goalsHome ?? null,
      goals_away: live[f.id]?.goalsAway ?? null,
      updated_at: new Date(now).toISOString(),
    }));
}

const DONE_STATUSES = new Set(["FT", "AET", "PEN", "CANC", "ABD", "AWD", "WO"]);

/**
 * Agenda dos times escolhidos (coração e/ou simpatias) nos campeonatos deles: os próximos jogos (de hoje em diante,
 * sem os encerrados) e, para o time do coração, quantos jogos ele tem na temporada ("Ver os N jogos").
 */
export function useTeamsSchedule(teamIds: number[], leagueIds: number[], countTeamId?: number | null, seasons: number[] = []) {
  const [upcoming, setUpcoming] = useState<DayGame[]>([]);
  const [total, setTotal] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const ids = [...new Set(teamIds)].sort((a, b) => a - b).join(",");
  const leagues = [...new Set(leagueIds)].sort((a, b) => a - b).join(",");
  const seasonKey = [...new Set(seasons)].join(",");

  useEffect(() => {
    let alive = true;
    if (!ids || !leagues) {
      setUpcoming([]);
      setTotal(null);
      return;
    }
    setLoading(true);
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const leagueList = leagues.split(",").map(Number);
    void (async () => {
      try {
        const { data } = await (supabase as any)
          .from("league_fixtures")
          .select(COLS)
          .in("league_id", leagueList)
          .or(`home_id.in.(${ids}),away_id.in.(${ids})`)
          .gte("kickoff", today.toISOString())
          .order("kickoff", { ascending: true })
          .limit(40);
        let list = ((data || []) as DayGame[]).filter((g) => !DONE_STATUSES.has(g.status));
        // Agenda do próprio time (a mesma do "Próximo jogo" do Início): traz jogos que o calendário do campeonato ainda não tem
        if (countTeamId) {
          const { data: row } = await (supabase as any).from("team_fixtures_cache").select("payload").eq("team_id", countTeamId).maybeSingle();
          const extra = teamCacheGames(row?.payload, Date.now());
          const seen = new Set(list.map((g) => g.fixture_id));
          list = [...list, ...extra.filter((g) => !seen.has(g.fixture_id))].sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime());
        }
        if (alive) setUpcoming(list);
      } catch {
        if (alive) setUpcoming([]);
      }
      if (countTeamId) {
        try {
          let q = (supabase as any)
            .from("league_fixtures")
            .select("fixture_id", { count: "exact", head: true })
            .in("league_id", leagueList)
            .or(`home_id.eq.${countTeamId},away_id.eq.${countTeamId}`);
          if (seasonKey) q = q.in("season", seasonKey.split(",").map(Number));
          const { count } = await q;
          if (alive) setTotal(typeof count === "number" ? count : null);
        } catch {
          if (alive) setTotal(null);
        }
      }
      if (alive) setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [ids, leagues, countTeamId, seasonKey]);

  return { upcoming, total, loading };
}
