// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

type Q = { table: string; head: boolean; or: string | null; ins: Record<string, any[]>; gte?: string; lt?: string };
const state: {
  clubs: Record<string, { team: any; competitions: any[] }>;
  games: any[]; upcoming: any[]; total: number | null; payload: any; symps: string[];
  queries: Q[]; invokes: any[];
  viewed: string | null; heart: string | null; reset: any;
} = { clubs: {}, games: [], upcoming: [], total: null, payload: null, symps: [], queries: [], invokes: [], viewed: "Vila Nova", heart: "Vila Nova", reset: vi.fn() };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (name: string, opts: any) => {
        state.invokes.push({ name, body: opts?.body });
        const c = state.clubs[opts?.body?.clubName];
        return Promise.resolve({ data: { team: c?.team ?? null, competitions: c?.competitions ?? [] }, error: null });
      },
    },
    from: (table: string) => {
      const rec: Q = { table, head: false, or: null, ins: {} };
      state.queries.push(rec);
      const q: any = {};
      q.select = (_c: string, o?: any) => ((rec.head = !!o?.head), q);
      q.in = (c: string, v: any[]) => ((rec.ins[c] = v), q);
      q.or = (s: string) => ((rec.or = s), q);
      q.eq = () => q;
      q.gte = (_c: string, v: string) => ((rec.gte = v), q);
      q.lt = (_c: string, v: string) => ((rec.lt = v), q);
      q.order = () => q;
      q.limit = () => Promise.resolve({ data: rec.or ? state.upcoming : state.games, error: null });
      q.maybeSingle = () => Promise.resolve({ data: table === "team_fixtures_cache" ? { payload: state.payload } : null, error: null });
      q.then = (res: any, rej: any) => (rec.head ? Promise.resolve({ count: state.total }) : Promise.resolve({ data: [], error: null })).then(res, rej);
      return q;
    },
  },
}));
vi.mock("@/contexts/ViewedClubContext", () => ({
  useViewedClub: () => ({
    viewedClubName: state.viewed,
    viewedClubId: null,
    heartClubName: state.heart,
    setViewedClubName: vi.fn(),
    resetToHeart: state.reset,
    isViewingHeart: state.viewed === state.heart,
  }),
}));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }),
}));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/hooks/useMySympathies", () => ({ useMySympathies: () => state.symps }));
vi.mock("@/hooks/useClubTheme", () => ({ useClubTheme: () => ({ primaryHex: null, secondaryHex: null }) }));
vi.mock("@/components/hc/ClubSearchSheet", () => ({
  roundBtn: "",
  ClubSearchSheet: ({ open }: any) => (open ? <div data-testid="search-sheet" /> : null),
}));

import Jogos from "./Jogos";
import { clearCompetitionsCache, teamCacheGames } from "@/hooks/useDayGames";

// Relógio fixo: segunda, 12/10/2026, 15h. A semana mostrada vai de domingo 11/10 a domingo 18/10.
const at = (day: number, hour = 16) => new Date(2026, 9, day, hour, 0, 0).toISOString();
const g = (id: number, league: number, h: [number, string], a: [number, string], over: any = {}) => ({
  fixture_id: id, league_id: league, league_name: "Serie B", league_logo: null, country: "Brazil", season: 2026,
  round: "Regular Season - 30", kickoff: at(12), status: "NS", elapsed: null, extra: null, home_id: h[0], home_name: h[1], home_logo: null, away_id: a[0], away_name: a[1], away_logo: null,
  goals_home: null, goals_away: null, updated_at: new Date().toISOString(), ...over,
});

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/jogos"]}>
      <Routes>
        <Route path="/jogos" element={<Jogos />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
const rowsOfDay = () => within(screen.getByTestId("jogos-day")).queryAllByTestId("match-row");

describe("Tela Jogos (mockup aprovado, tela 05)", () => {
  afterEach(() => vi.useRealTimers());
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date(2026, 9, 12, 15, 0, 0));
    clearCompetitionsCache();
    state.viewed = "Vila Nova";
    state.heart = "Vila Nova";
    state.symps = [];
    state.clubs = {
      "Vila Nova": { team: { id: 142, name: "Vila Nova", logo: "x" }, competitions: [{ leagueId: 72, leagueName: "Serie B", leagueLogo: null, country: "Brazil", season: 2026 }] },
      Palmeiras: { team: { id: 121, name: "Palmeiras", logo: "p" }, competitions: [{ leagueId: 71, leagueName: "Serie A", leagueLogo: null, country: "Brazil", season: 2026 }] },
    };
    state.queries = [];
    state.invokes = [];
    state.reset = vi.fn();
    state.total = null;
    state.payload = null;
    state.games = [
      g(1, 72, [142, "Vila Nova"], [77, "Novorizontino"], { status: "2H", elapsed: 63, goals_home: 2, goals_away: 1, kickoff: at(12, 14) }),
      g(2, 72, [10, "Time A"], [11, "Time B"], { status: "FT", goals_home: 0, goals_away: 3, kickoff: at(12, 12) }),
      g(4, 72, [14, "Tombense"], [142, "Vila Nova"], { kickoff: at(16) }),
    ];
    state.upcoming = [g(4, 72, [14, "Tombense"], [142, "Vila Nova"], { kickoff: at(16) }), g(5, 72, [142, "Vila Nova"], [15, "Time F"], { kickoff: at(20), round: "Regular Season - 31" })];
  });

  it("pede só os campeonatos do clube e os jogos da semana mostrada (domingo a domingo)", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    expect(state.invokes[0]).toEqual({ name: "league-standings", body: { clubName: "Vila Nova" } });
    const week = state.queries.find((q) => q.table === "league_fixtures" && !q.or && !q.head)!;
    expect(week.ins.league_id).toEqual([72]);
    expect(new Date(week.gte!).getTime()).toBe(new Date(2026, 9, 11).getTime());
    expect(new Date(week.lt!).getTime()).toBe(new Date(2026, 9, 19).getTime());
  });

  it("chip do time do coração (padrão): só os jogos dele; 'Todos' mostra os concorrentes do campeonato", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    expect(screen.getByTestId("chip-heart").getAttribute("aria-selected")).toBe("true");
    expect(rowsOfDay().length).toBe(1);
    expect(rowsOfDay()[0].textContent).toContain("Novorizontino");
    fireEvent.click(screen.getByTestId("chip-all"));
    await waitFor(() => expect(rowsOfDay().length).toBe(2));
    expect(screen.getByTestId("jogos-day").textContent).toContain("Time A");
    expect(screen.queryByTestId("chip-symp")).toBeNull(); // sem simpatias, sem o chip
  });

  it("ao vivo: minuto em vermelho, placar, e o jogo encerrado mostra 'Fim'", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    const live = rowsOfDay()[0];
    expect(within(live).getByTestId("row-minute").textContent).toBe("63'");
    expect(within(live).getByTestId("row-score").textContent).toBe("2 – 1");
    expect(within(live).getByTestId("row-side").textContent).toBe("jogos.home");
    fireEvent.click(screen.getByTestId("chip-all"));
    await waitFor(() => expect(rowsOfDay().length).toBe(2));
    expect(rowsOfDay()[1].textContent).toContain("jogos.ft");
  });

  it("'N ao vivo' conta os jogos ao vivo e filtra só eles; sem jogo ao vivo diz 'Nenhum ao vivo'", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    expect(screen.getByTestId("live-count").textContent).toBe("1");
    expect(screen.getByTestId("live-label").textContent).toBe("jogos.live_one");
    fireEvent.click(screen.getByTestId("chip-all"));
    fireEvent.click(screen.getByTestId("live-toggle"));
    await waitFor(() => expect(rowsOfDay().length).toBe(1));
    expect(rowsOfDay()[0].textContent).toContain("Novorizontino");
  });

  it("sem jogo ao vivo: 'Nenhum ao vivo' e o botão fica desligado", async () => {
    state.games = [g(4, 72, [14, "Tombense"], [142, "Vila Nova"], { kickoff: at(16) })];
    renderPage();
    await screen.findByTestId("jogos-empty");
    expect(screen.getByTestId("live-label").textContent).toBe("jogos.none_live");
    expect((screen.getByTestId("live-toggle") as HTMLButtonElement).disabled).toBe(true);
  });

  it("hoje sem jogo: 'Sem jogos hoje', frase com o próximo jogo e 'Ir para' leva ao dia certo", async () => {
    state.games = [g(4, 72, [14, "Tombense"], [142, "Vila Nova"], { kickoff: at(16) })];
    renderPage();
    const empty = await screen.findByTestId("jogos-empty");
    expect(empty.textContent).toContain("jogos.no_games_today");
    expect(empty.textContent).toContain('"club":"Vila Nova"');
    expect(empty.textContent).toContain('"date":"16/10"');
    expect(screen.getByTestId("day-2026-10-12").getAttribute("aria-selected")).toBe("true");
    fireEvent.click(screen.getByTestId("go-next-day"));
    await waitFor(() => expect(rowsOfDay().length).toBe(1));
    expect(screen.getByTestId("day-2026-10-16").getAttribute("aria-selected")).toBe("true");
    expect(rowsOfDay()[0].textContent).toContain("Tombense");
  });

  it("próximo jogo fora da semana: 'Ir para' troca a semana", async () => {
    state.games = [];
    state.upcoming = [g(9, 72, [142, "Vila Nova"], [15, "Time F"], { kickoff: at(27) })];
    renderPage();
    await screen.findByTestId("jogos-empty");
    fireEvent.click(await screen.findByTestId("go-next-day"));
    expect(await screen.findByTestId("day-2026-10-27")).toBeTruthy();
    expect(screen.getByTestId("day-2026-10-27").getAttribute("aria-selected")).toBe("true");
  });

  it("pontinhos: laranja no dia de jogo do time do coração e branco no dia de jogo de simpatia", async () => {
    state.symps = ["Palmeiras"];
    state.games = [...state.games, g(7, 71, [121, "Palmeiras"], [30, "Santos"], { league_name: "Serie A", kickoff: at(14) })];
    renderPage();
    await screen.findByTestId("chip-symp");
    await waitFor(() => expect(within(screen.getByTestId("day-2026-10-14")).queryByTestId("mark-symp")).toBeTruthy());
    expect(within(screen.getByTestId("day-2026-10-16")).getByTestId("mark-heart")).toBeTruthy();
    // Dia sem nenhum jogo: nenhum ponto
    for (const d of ["11", "12", "13", "15", "17", "18"].filter((x) => x !== "12")) {
      expect(within(screen.getByTestId(`day-2026-10-${d}`)).queryByTestId("mark-heart")).toBeNull();
      expect(within(screen.getByTestId(`day-2026-10-${d}`)).queryByTestId("mark-symp")).toBeNull();
    }
    // A semana também pede o campeonato da simpatia
    await waitFor(() => expect(state.queries.some((q) => q.table === "league_fixtures" && !q.or && !q.head && q.ins.league_id?.includes(71))).toBe(true));
    // Chip Simpatias: só os jogos das simpatias
    fireEvent.click(screen.getByTestId("chip-symp"));
    fireEvent.click(screen.getByTestId("day-2026-10-14"));
    await waitFor(() => expect(rowsOfDay().length).toBe(1));
    expect(rowsOfDay()[0].textContent).toContain("Palmeiras");
  });

  it("PRÓXIMOS JOGOS: cartão grande do primeiro + linhas com Casa/Fora; 'Ver os N jogos' abre a Página do clube", async () => {
    state.total = 38;
    renderPage();
    const box = await screen.findByTestId("proximos-jogos");
    expect(within(box).getByTestId("next-game-card").textContent).toContain("Tombense");
    const rows = within(box).getAllByTestId("match-row");
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain("R31");
    expect(within(rows[0]).getByTestId("row-side").textContent).toBe("jogos.home");
    const link = await within(box).findByTestId("all-games-link");
    await waitFor(() => expect(link.textContent).toContain('"n":38'));
    fireEvent.click(link);
    expect((await screen.findByTestId("where")).textContent).toBe("/clube/142?liga=72&temp=2026&aba=jogos");
  });

  it("a agenda do time (mesma do Início) completa os próximos jogos que o calendário ainda não tem", async () => {
    state.upcoming = [];
    state.payload = {
      next: [{ id: 99, date: at(25), status: "NS", league: { id: 600, name: "Goiano - 1", logo: "", round: "Regular Season - 1" }, home: { id: 50, name: "Jataiense", logo: "" }, away: { id: 142, name: "Vila Nova", logo: "" } }],
    };
    renderPage();
    const card = await screen.findByTestId("next-game-card");
    expect(card.textContent).toContain("Jataiense");
    expect(card.textContent).toContain("Goiano · R1");
  });

  it("teamCacheGames: ignora jogo encerrado e jogo que já passou", () => {
    const now = new Date(2026, 9, 12, 15).getTime();
    const out = teamCacheGames(
      {
        next: [
          { id: 1, date: at(20), status: "NS", league: { id: 1 }, home: { id: 1 }, away: { id: 2 } },
          { id: 2, date: at(10), status: "NS", league: { id: 1 }, home: { id: 1 }, away: { id: 2 } },
          { id: 3, date: at(21), status: "NS", league: { id: 1 }, home: { id: 1 }, away: { id: 2 } },
        ],
        live_state: { 3: { finished: true } },
      },
      now,
    );
    expect(out.map((g) => g.fixture_id)).toEqual([1]);
  });

  it("tocar no time abre a Página do clube; 'Tabela e chances' abre a aba Chances do campeonato", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    fireEvent.click(within(rowsOfDay()[0]).getByLabelText("Novorizontino"));
    expect((await screen.findByTestId("where")).textContent).toBe("/clube/77?liga=72&temp=2026");
  });

  it("link 'Tabela e chances'", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    fireEvent.click(screen.getByTestId("table-link"));
    expect((await screen.findByTestId("where")).textContent).toBe("/clube/142?liga=72&temp=2026&aba=chances");
  });

  it("setas do computador trocam de semana e pedem os jogos da nova semana", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    fireEvent.click(screen.getByTestId("week-next"));
    expect(await screen.findByTestId("day-2026-10-25")).toBeTruthy();
    await waitFor(() => expect(state.queries.some((q) => q.table === "league_fixtures" && !q.or && !q.head && new Date(q.gte!).getTime() === new Date(2026, 9, 18).getTime())).toBe(true));
  });

  it("ao trocar de dia, a página NÃO pula para o topo (a faixa dos dias está na tela)", async () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderPage();
    await screen.findAllByTestId("sec-league");
    spy.mockClear();
    fireEvent.click(screen.getByTestId("day-2026-10-13"));
    await new Promise((r) => setTimeout(r, 30));
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });

  it("ao trocar de dia com a faixa fora da tela, sobe suave só até ela", async () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderPage();
    await screen.findAllByTestId("sec-league");
    const strip = screen.getByTestId("day-strip");
    strip.getBoundingClientRect = () => ({ top: -300 }) as DOMRect;
    spy.mockClear();
    fireEvent.click(screen.getByTestId("day-2026-10-13"));
    await waitFor(() => expect(spy).toHaveBeenCalledWith(expect.objectContaining({ behavior: "smooth" })));
    spy.mockRestore();
  });

  it("tocar no último dia da faixa (domingo seguinte) NÃO troca a semana debaixo do dedo", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    const ids = () => Array.from(screen.getByTestId("day-strip").querySelectorAll("button")).map((b) => b.getAttribute("data-testid"));
    const before = ids();
    fireEvent.click(screen.getByTestId(before[7]!));
    expect(ids()).toEqual(before);
    expect(screen.getByTestId(before[7]!).getAttribute("aria-selected")).toBe("true");
  });

  it("deslizar o dedo na faixa dos dias rola a faixa, não troca o dia", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    const before = screen.getByTestId("day-strip").querySelector('[aria-selected="true"]')?.getAttribute("data-testid");
    const day = screen.getByTestId("day-2026-10-13");
    fireEvent.touchStart(day, { touches: [{ clientX: 300, clientY: 100 }] });
    fireEvent.touchEnd(day, { changedTouches: [{ clientX: 100, clientY: 100 }] });
    expect(screen.getByTestId("day-strip").querySelector('[aria-selected="true"]')?.getAttribute("data-testid")).toBe(before);
  });

  it("lupa (celular) abre a busca de clube", async () => {
    renderPage();
    await screen.findAllByTestId("sec-league");
    act(() => fireEvent.click(screen.getByTestId("search-toggle")));
    expect(screen.getByTestId("search-sheet")).toBeTruthy();
  });

  it("clube consultado (não é o do coração): aviso e 'Meu clube' volta ao coração", async () => {
    state.viewed = "Palmeiras";
    renderPage();
    expect((await screen.findByTestId("club-chip")).textContent).toContain("jogos.consulting_club");
    fireEvent.click(screen.getByTestId("back-to-mine"));
    expect(state.reset).toHaveBeenCalled();
  });

  it("sem clube escolhido: pede para escolher e não consulta nada", async () => {
    state.viewed = null;
    state.heart = null;
    renderPage();
    expect(await screen.findByTestId("jogos-pick")).toBeTruthy();
    expect(state.invokes.length).toBe(0);
    expect(state.queries.filter((q) => q.table === "league_fixtures").length).toBe(0);
  });

  it("clube sem campeonato em andamento: mensagem clara", async () => {
    state.clubs["Vila Nova"].competitions = [];
    state.games = [];
    renderPage();
    expect(await screen.findByTestId("jogos-no-comp")).toBeTruthy();
  });
});
