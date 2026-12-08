// @vitest-environment jsdom
/** Aba "Tabela" da Página do clube (roteiro visual-novo/tabela). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const state: { standings: any; prog: Record<number, any> } = { standings: null, prog: {} };

const season = {
  team: { id: 142, name: "Vila Nova", logo: null },
  league: { id: 72, season: 2026, name: "Serie B", logo: "", country: "Brazil" },
  summary: { played: 37, win: 19, draw: 9, lose: 9, goalsFor: 58, goalsAgainst: 43, goalsDiff: 15, points: 66, pct: 59, form: ["V"] },
  games: [],
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (name: string, opts: any) => {
        const data = name === "league-standings" ? state.standings : name === "league-prognosis" ? (state.prog[opts.body.leagueId] ?? { supported: false, groups: [] }) : season;
        return Promise.resolve({ data, error: null });
      },
    },
    from: () => {
      const q: any = { select: () => q, eq: () => q, maybeSingle: () => Promise.resolve({ data: { cor_primaria: "#E30613", cor_secundaria: "#FFFFFF" }, error: null }) };
      return q;
    },
  },
}));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }) }));
vi.mock("@/hooks/useClubTheme", () => ({ useClubTheme: () => ({ primaryHex: "#111111", secondaryHex: "#2a2a2a" }) }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => null }));
vi.mock("@/components/hc/ClubSearchSheet", () => ({ ClubSearchSheet: () => null }));

import { clearPrognosisCache } from "@/hooks/useLeaguePrognosis";
import Clube from "./Clube";

const soon = () => new Date(Date.now() + 2 * 86400_000).toISOString();
const match = (league: number, round: string) => ({
  id: league, date: soon(), status: "NS", venue: "Estádio OBA", league: { id: league, name: "L", round },
  home: { id: 142, name: "Vila Nova", logo: "" }, away: { id: 5, name: "Avai", logo: "" }, goals: { home: null, away: null },
});
const table = (n = 20) =>
  Array.from({ length: n }, (_, i) => ({
    position: i + 1, teamId: i === 2 ? 142 : 500 + i, name: i === 2 ? "Vila Nova" : `Time ${i + 1}`, points: 71 - i, played: 37, win: 20, draw: 11, lose: 6, goalsFor: 61, goalsAgainst: 39, goalsDiff: 22 - i * 2,
  }));
const serieB = { leagueId: 72, leagueName: "Serie B", leagueType: "League", country: "Brazil", season: 2026, standings: table(), nextMatch: match(72, "Regular Season - 38"), liveMatch: null };
const goiano = { leagueId: 628, leagueName: "Goiano - 1", leagueType: "League", country: "Brazil", season: 2027, standings: table(12), nextMatch: { ...match(628, "Regular Season - 1"), date: new Date(Date.now() + 9 * 86400_000).toISOString() }, liveMatch: null };
const copa = { leagueId: 73, leagueName: "Copa Do Brasil", leagueType: "Cup", country: "Brazil", season: 2027, standings: [], nextMatch: { ...match(73, "Round of 16"), date: new Date(Date.now() + 20 * 86400_000).toISOString() }, liveMatch: null };

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
const renderAt = (url = "/clube/142?liga=72&temp=2026&aba=tabela") => {
  Element.prototype.scrollIntoView = vi.fn();
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/clube/:teamId" element={<><Clube /><Where /></>} />
      </Routes>
    </MemoryRouter>,
  );
};
const panel = () => screen.getByTestId("club-table");

describe("Página do clube — aba Tabela", () => {
  beforeEach(() => {
    clearPrognosisCache();
    state.standings = { team: { id: 142, name: "Vila Nova" }, competitions: [serieB, goiano, copa] };
    state.prog = {};
  });

  it("a aba Tabela vem logo depois de Jogos e abre pelo endereço ?aba=tabela", async () => {
    renderAt();
    const names = within(screen.getByTestId("club-tabs")).getAllByRole("button").map((b) => b.textContent);
    expect(names.slice(0, 3)).toEqual(["clube.tab_games", "clube.tab_table", "clube.tab_chances"]);
    expect(await screen.findByTestId("table-card")).toBeTruthy();
    expect(screen.getByTestId("tab-tabela")).toBeTruthy();
  });

  it("posição, escudo e nome ficam parados à esquerda e a linha do clube é destacada", async () => {
    renderAt();
    await screen.findByTestId("table-card");
    const cells = within(panel()).getAllByTestId("grid-team-cell");
    expect(cells).toHaveLength(20);
    expect(cells[0].className).toContain("sticky");
    expect(cells[0].className).toContain("left-0");
    const mine = within(panel()).getAllByTestId("grid-row").find((r) => r.getAttribute("data-mine") === "true")!;
    expect(mine.getAttribute("data-team-id")).toBe("142");
    expect(within(mine).getByText("Vila Nova").className).toContain("font-bold");
  });

  it("mostra todas as colunas de números e as faixas da Série B", async () => {
    renderAt();
    await screen.findByTestId("table-card");
    expect(within(panel()).getAllByTestId("grid-head-stat").map((h) => h.textContent)).toEqual(["P", "J", "V", "E", "D", "GP", "GC", "SG"]);
    expect(within(panel()).getAllByTestId("zone-head").map((h) => h.textContent)).toEqual(["Acesso Direto", "Play-off de Acesso", "tabela.neutral", "Rebaixamento"]);
    const first = within(panel()).getAllByTestId("grid-row")[0];
    expect(within(first).getByTestId("cell-sg").textContent).toBe("+22");
    expect(within(first).getByTestId("cell-gc").textContent).toBe("39");
  });

  it("os botões trocam de competição; copa em mata-mata mostra a fase e o confronto", async () => {
    renderAt();
    await screen.findByTestId("table-card");
    const chips = within(panel()).getByTestId("comp-chips");
    expect(within(chips).getAllByRole("button").map((b) => b.textContent)).toEqual(["🏆 Série B 2026", "Goiano 2027", "Copa Do Brasil 2027"]);
    fireEvent.click(within(chips).getByText("Goiano 2027"));
    expect(within(panel()).getAllByTestId("grid-row")).toHaveLength(12);
    fireEvent.click(within(panel()).getByText("Copa Do Brasil 2027"));
    expect(within(panel()).getByTestId("knockout-note").textContent).toContain("competitions.knockout_note");
    expect(within(panel()).queryByTestId("table-card")).toBeNull();
  });

  it("abre na competição do endereço", async () => {
    renderAt("/clube/142?liga=628&temp=2027&aba=tabela");
    await screen.findByTestId("table-card");
    expect(within(panel()).getAllByTestId("grid-row")).toHaveLength(12);
  });

  it("tocar num clube da tabela abre a página dele já na Tabela", async () => {
    renderAt();
    await screen.findByTestId("table-card");
    fireEvent.click(within(panel()).getByText("Time 1"));
    expect(screen.getByTestId("where").textContent).toBe("/clube/500?liga=72&temp=2026&aba=tabela");
  });

  it("clube sem campeonato no momento não mostra tabela velha", async () => {
    state.standings = { team: { id: 142 }, competitions: [{ ...serieB, nextMatch: null }] };
    renderAt();
    expect((await screen.findByTestId("table-empty")).textContent).toBe("competitions.empty");
  });
});
