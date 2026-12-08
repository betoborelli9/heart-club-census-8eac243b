// @vitest-environment jsdom
/** Aba "Tabela" da Página do clube (roteiro visual-novo/tabela). */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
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
const img = vi.hoisted(() => ({ toPng: vi.fn(), toast: vi.fn() }));
vi.mock("html-to-image", () => ({ toPng: img.toPng }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: img.toast }) }));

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
    // a aba Jogos fica escondida de verdade (no computador o "lg:grid" ganhava do atributo hidden)
    const jogos = screen.getByTestId("tab-jogos");
    expect(jogos.hidden).toBe(true);
    expect(jogos.className).not.toContain("grid");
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

  it("primeiras fases da copa e liga sem classificação publicada também aparecem; amistoso não", async () => {
    const copaCedo = { ...copa, leagueType: null, nextMatch: { ...copa.nextMatch, league: { id: 73, name: "L", round: "5th Round" } } };
    const serieD = { ...serieB, leagueId: 75, leagueName: "Serie D", season: 2027, standings: [], nextMatch: { ...match(75, "Regular Season - 1"), date: new Date(Date.now() + 30 * 86400_000).toISOString() } };
    const amistoso = { ...copa, leagueId: 667, leagueName: "Friendlies Clubs", nextMatch: match(667, "Club Friendlies 1") };
    state.standings = { team: { id: 142 }, competitions: [serieB, copaCedo, serieD, amistoso] };
    renderAt();
    await screen.findByTestId("table-card");
    const chips = within(panel()).getByTestId("comp-chips");
    expect(within(chips).getAllByRole("button").map((b) => b.textContent)).toEqual(["🏆 Série B 2026", "Copa Do Brasil 2027", "Série D 2027"]);
    fireEvent.click(within(chips).getByText("Copa Do Brasil 2027"));
    expect(within(panel()).getByTestId("knockout-note").textContent).toContain("5ª fase");
    fireEvent.click(within(panel()).getByText("Série D 2027"));
    const pending = within(panel()).getByTestId("pending-note");
    expect(pending.textContent).toContain("competitions.table_pending");
    expect(pending.textContent).toContain("Rodada 1");
    expect(within(panel()).queryByTestId("table-card")).toBeNull();
    expect(within(panel()).queryByTestId("table-share")).toBeNull();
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
  // distribuição de posição final: o clube (3º) tem 3% de acesso direto e 79% de até o 6º
  const mineDist = [0.01, 0.02, 0.4, 0.2, 0.1, 0.06, 0.21, ...Array(13).fill(0)];
  const prog = (leagueId: number, rows: any[], zones: any[] = [], remaining = 1) => ({
    supported: true,
    league: { id: leagueId },
    groups: [{ zones, teams: rows.map((r) => ({ id: r.teamId, name: r.name, position: r.position, points: r.points, remaining, dist: r.teamId === 142 ? mineDist : rows.map((_, i) => (i === r.position - 1 ? 1 : 0)), zoneProb: {}, title: 0 })) }],
  });
  const heads = () => within(panel()).getAllByTestId("grid-head-chance").map((h) => h.textContent);

  it("Série B: título, rodadas que faltam, três cartões e as colunas ACESSO · PO+ · CAI", async () => {
    state.prog[72] = prog(72, table());
    renderAt();
    await screen.findByTestId("table-cards");
    expect(within(panel()).getByText("tabela.title")).toBeTruthy();
    expect(within(panel()).getByTestId("table-subtitle").textContent).toContain('tabela.left:{"count":1}');
    expect(within(panel()).getByTestId("table-subtitle").textContent).toContain('tabela.highlight:{"club":"Vila Nova"}');
    expect(within(panel()).getAllByTestId("table-card-chance").map((c) => c.textContent)).toEqual([
      'tabela.card_access3%tabela.pos_two:{"a":1,"b":2}',
      'tabela.card_better:{"zone":"tabela.card_playoff"}79%tabela.pos_upto:{"b":6}',
      'tabela.card_drop0%tabela.pos_range:{"a":17,"b":20}',
    ]);
    expect(heads()).toEqual(["tabela.col_access", "PO+", "tabela.col_drop"]);
    const mine = within(panel()).getAllByTestId("grid-row")[2];
    expect(within(mine).getAllByTestId("cell-chance").map((c) => c.textContent)).toEqual(["3%", "79%", "–"]);
    // queda a partir de 50% em vermelho
    const last = within(panel()).getAllByTestId("grid-row")[19];
    const drop = within(last).getAllByTestId("cell-chance")[2];
    expect(drop.textContent).toBe(">99%");
    expect(drop.className).toContain("text-hc-red");
    expect(within(panel()).getByTestId("table-swipe").textContent).toBe("tabela.swipe");
  });

  it("as colunas de chance mudam conforme a liga", async () => {
    const serieA = { ...serieB, leagueId: 71, leagueName: "Serie A" };
    state.standings = { team: { id: 142 }, competitions: [serieA] };
    state.prog[71] = prog(71, table());
    renderAt("/clube/142?liga=71&temp=2026&aba=tabela");
    await screen.findByTestId("table-cards");
    expect(heads()).toEqual(["tabela.col_title", "LIB+", "SUL+", "tabela.col_drop"]);
  });

  it("liga sem regra escrita: faixas e colunas vêm da descrição da tabela", async () => {
    const outra = { ...serieB, leagueId: 307, leagueName: "Pro League", country: "Saudi-Arabia", standings: table(12) };
    state.standings = { team: { id: 142 }, competitions: [outra] };
    state.prog[307] = prog(307, table(12), [
      { label: "Promotion - AFC Champions League Elite", positions: [1, 2, 3] },
      { label: "Relegation - Division 1", positions: [11, 12] },
    ]);
    renderAt("/clube/142?liga=307&temp=2026&aba=tabela");
    await screen.findByTestId("table-cards");
    expect(within(panel()).getAllByTestId("zone-head").map((h) => h.textContent)).toEqual(["AFC Champions League Elite", "tabela.neutral", "Rebaixamento"]);
    expect(heads()).toEqual(["tabela.col_title", "UCL+", "tabela.col_drop"]);
  });

  it("liga sem cálculo de chances: só os números e o aviso", async () => {
    renderAt();
    await screen.findByTestId("table-no-chances");
    expect(within(panel()).getByTestId("table-no-chances").textContent).toBe("chances.unsupported");
    expect(within(panel()).queryAllByTestId("grid-head-chance")).toHaveLength(0);
    expect(within(panel()).queryByTestId("table-cards")).toBeNull();
    expect(within(panel()).getAllByTestId("grid-row")).toHaveLength(20);
  });

  it("embaixo da tabela: legenda das cores, siglas, 'Como calculamos' e o regulamento em 'Ver'", async () => {
    state.prog[72] = prog(72, table());
    renderAt();
    await screen.findByTestId("table-cards");
    const rules = within(panel()).getByTestId("rules-card");
    expect(rules.textContent).toContain('tabela.rules_title:{"name":"Série B 2026"}');
    expect(within(rules).getByTestId("rules-legend").textContent).toBe("Acesso DiretoPlay-off de AcessoRebaixamento");
    expect(within(rules).getByTestId("rules-text").textContent).toContain("tabela.abbr");
    expect(within(rules).getByTestId("rules-text").textContent).toContain('tabela.sum:{"col":"PO+","zone":"Acesso Direto"}');
    expect(within(rules).getByTestId("rules-text").textContent).toContain("tabela.estimate");
    expect(within(rules).queryByTestId("rules-full")).toBeNull();
    fireEvent.click(within(rules).getByTestId("rules-toggle"));
    expect(within(rules).getByTestId("rules-full").textContent).toContain("Semifinais do Acesso");
    fireEvent.click(within(rules).getByTestId("rules-how"));
    expect(screen.getByTestId("how-dialog").textContent).toContain("chances.how_title");
  });

  it("liga sem regulamento escrito e sem chances: sem 'Ver' e sem frase de estimativa", async () => {
    renderAt("/clube/142?liga=628&temp=2027&aba=tabela");
    await screen.findByTestId("table-no-chances");
    const rules = within(panel()).getByTestId("rules-card");
    expect(within(rules).queryByTestId("rules-toggle")).toBeNull();
    expect(within(rules).queryByTestId("rules-how")).toBeNull();
    expect(within(rules).getByTestId("rules-text").textContent).toBe("tabela.abbr.");
  });

  it("computador: o cartão da tabela tem o próprio título e as chances vão para a coluna da direita", async () => {
    state.prog[72] = prog(72, table());
    renderAt();
    await screen.findByTestId("table-cards");
    expect(within(panel()).getByTestId("table-card-header").textContent).toBe('tabela.title · Série B 2026tabela.left:{"count":1}tabela.share');
    expect(within(panel()).getByTestId("table-chances-title").textContent).toBe('tabela.chances_of:{"club":"Vila Nova"}');
    expect(within(panel()).getByTestId("table-header").className).toContain("lg:hidden");
  });

  describe("compartilhar", () => {
    const shareButton = () => within(within(panel()).getByTestId("table-header")).getByTestId("table-share");
    // a imagem só é "tirada" quando o teste libera, para dar tempo de olhar o cartão
    let release: (url: string) => void;
    const share = vi.fn();
    beforeEach(() => {
      img.toPng.mockReset().mockImplementation(() => new Promise<string>((r) => (release = r)));
      img.toast.mockReset();
      share.mockReset().mockResolvedValue(undefined);
      Object.assign(navigator, { share, canShare: () => true });
      vi.stubGlobal("fetch", vi.fn(async () => ({ blob: async () => new Blob(["x"], { type: "image/png" }) })));
      state.prog[72] = prog(72, table());
      // o ambiente de teste não carrega imagens: considera que já carregaram
      vi.spyOn(HTMLImageElement.prototype, "complete", "get").mockReturnValue(true);
    });

    it("a imagem tem o próximo jogo, a tabela só com P e J + chances e a assinatura com votenoseutime.com.br", async () => {
      renderAt();
      await screen.findByTestId("table-cards");
      expect(screen.queryByTestId("share-card")).toBeNull();
      fireEvent.click(shareButton());
      const card = screen.getByTestId("share-card");
      expect(card.textContent).toContain("Série B 2026");
      expect(within(card).getByTestId("share-next").textContent).toContain("tabela.next_match · Rodada 38");
      expect(within(card).getByTestId("share-next").textContent).toContain("Estádio OBA");
      expect(within(card).getAllByTestId("grid-head-stat").map((h) => h.textContent)).toEqual(["P", "J"]);
      expect(within(card).getAllByTestId("grid-head-chance")).toHaveLength(3);
      expect(within(card).getAllByTestId("grid-row")).toHaveLength(20);
      const signature = within(card).getByTestId("share-signature").textContent;
      expect(signature).toContain("votenoseutime.com.br");
      expect(signature).toContain("tabela.share_slogan");
      expect(card.textContent).not.toContain("heartclubapp");

      await waitFor(() => expect(img.toPng).toHaveBeenCalledTimes(1), { timeout: 3000 });
      release("data:image/png;base64,eA==");
      await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
      expect(share.mock.calls[0][0].files[0].name).toBe("heart-club-tabela-vila-nova.png");
      await waitFor(() => expect(screen.queryByTestId("share-card")).toBeNull());
      expect(img.toast).not.toHaveBeenCalled();
    });

    it("se o celular recusar abrir o menu, o botão vira 'Enviar imagem' e o próximo toque envia", async () => {
      share.mockRejectedValueOnce(Object.assign(new Error("gesto"), { name: "NotAllowedError" }));
      renderAt();
      await screen.findByTestId("table-cards");
      fireEvent.click(shareButton());
      await waitFor(() => expect(img.toPng).toHaveBeenCalled(), { timeout: 3000 });
      release("data:image/png;base64,eA==");
      await waitFor(() => expect(shareButton().textContent).toContain("tabela.share_send"));
      fireEvent.click(shareButton());
      await waitFor(() => expect(shareButton().textContent).toContain("tabela.share"));
      expect(share).toHaveBeenCalledTimes(2);
      expect(img.toPng).toHaveBeenCalledTimes(1);
    });

    it("erro ao fazer a imagem mostra o aviso", async () => {
      img.toPng.mockReset().mockRejectedValue(new Error("falhou"));
      vi.spyOn(console, "error").mockImplementation(() => {});
      renderAt();
      await screen.findByTestId("table-cards");
      fireEvent.click(shareButton());
      await waitFor(() => expect(img.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "competitions.share_error_title" })), { timeout: 3000 });
      expect(share).not.toHaveBeenCalled();
    });
  });
});
