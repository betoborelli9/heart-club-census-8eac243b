// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const state: { payload: any; error: any; invokes: any[]; standings: any; viewed: any } = { payload: null, error: null, invokes: [], standings: null, viewed: null };
const squadPayload = { teamId: 142, updatedAt: new Date().toISOString(), coach: null, players: [{ id: 1, name: "Goleiro Um", pos: "Goalkeeper", number: 1, age: 30, photo: null }], moves: [] };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: {
      invoke: (name: string, opts: any) => {
        state.invokes.push({ name, body: opts?.body });
        return Promise.resolve({ data: name === "club-squad" ? squadPayload : name === "league-standings" ? state.standings : state.payload, error: state.error });
      },
    },
    from: () => {
      const q: any = {
        select: () => q,
        eq: () => q,
        maybeSingle: () =>
          Promise.resolve({
            data: { cor_primaria: "#E30613", cor_secundaria: "#000000", cor_terciaria: null, cor_quarta: null, estadio_nome: "Estádio OBA", estadio_capacidade: 11788, apelido: "Tigrão", mascote: "Tigre", fundado: 1943, cidade: "Goiânia, Goiás", pais: "Brazil", tem_feminino: true },
            error: null,
          }),
      };
      return q;
    },
  },
}));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }) }));
vi.mock("@/hooks/useClubTheme", () => ({ useClubTheme: () => ({ primaryHex: "#111111", secondaryHex: "#2a2a2a" }) }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => state.viewed }));
vi.mock("@/components/hc/ClubSearchSheet", () => ({
  ClubSearchSheet: ({ open, tab }: any) => (open ? <div data-testid="search-sheet" data-tab={tab} /> : null),
}));

import { clearPrognosisCache } from "@/hooks/useLeaguePrognosis";
import Clube, { resultFor, roundLabel } from "./Clube";

const g = (id: number, r: number, h: number, a: number, gh: number | null, ga: number | null, st: string, day: number, extra: any = {}) => ({
  id, date: new Date(2026, 3, day, 16, 0).toISOString(), st, r: `Regular Season - ${r}`, h, hn: h === 142 ? "Vila Nova" : `Time ${h}`, hl: null, a, an: a === 142 ? "Vila Nova" : `Time ${a}`, al: null, gh, ga, ...extra,
});

const payload = () => ({
  team: { id: 142, name: "Vila Nova", logo: null },
  league: { id: 72, season: 2026, name: "Serie B", logo: "", country: "Brazil" },
  summary: { played: 3, win: 1, draw: 1, lose: 1, goalsFor: 4, goalsAgainst: 4, goalsDiff: 0, points: 4, pct: 44, form: ["V", "E", "D"] },
  games: [
    g(1, 1, 142, 10, 2, 0, "FT", 1), // vitória
    g(2, 2, 11, 142, 1, 1, "FT", 8), // empate fora
    g(3, 3, 142, 12, 0, 2, "FT", 15), // derrota
    g(4, 4, 142, 13, 1, 0, "2H", 22, { el: 63, upd: new Date().toISOString() }), // ao vivo
    g(5, 5, 14, 142, null, null, "NS", 29),
  ],
});

const renderAt = (url = "/clube/142?liga=72&temp=2026") => {
  Element.prototype.scrollIntoView = vi.fn();
  return render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/clube/:teamId" element={<Clube />} />
      </Routes>
    </MemoryRouter>,
  );
};

describe("Página do clube — temporada completa", () => {
  beforeEach(() => {
    clearPrognosisCache();
    state.payload = payload();
    state.error = null;
    state.invokes = [];
    state.viewed = null;
  });

  it("pede ao servidor os jogos do time no campeonato certo e mostra resumo, cores e todos os jogos", async () => {
    renderAt();
    await screen.findByTestId("club-summary");
    expect(state.invokes[0]).toEqual({ name: "club-season", body: { teamId: 142, leagueId: 72, season: 2026 } });
    expect(screen.getAllByText("Vila Nova").length).toBeGreaterThan(0);
    await waitFor(() => expect(screen.getByTestId("club-hero").getAttribute("data-primary")).toBe("#E30613")); // cor do clube no cabeçalho
    expect(screen.getByTestId("club-hero-stripes")).toBeTruthy(); // regra do dono: as 3 listras
    fireEvent.click(screen.getAllByTestId("filter-all")[0]);
    expect(screen.getAllByTestId("game-row").length + screen.getAllByTestId("game-next").length).toBe(5);
    // resultado do ponto de vista do Vila: V, E, D
    expect(screen.getAllByTestId("game-result").map((e) => e.textContent)).toEqual(["D", "E", "V"]); // mais recente primeiro
  });

  it("o jogo ao vivo é o destaque, com minutos do próprio jogo; jogo encerrado mostra só o placar", async () => {
    renderAt();
    await screen.findByTestId("game-next");
    expect(screen.getByTestId("game-minute").textContent).toBe("63'");
    expect(screen.getByTestId("game-next").textContent).toContain("1 – 0");
    fireEvent.click(screen.getAllByTestId("filter-done")[0]);
    await waitFor(() => expect(screen.getAllByTestId("game-row").length).toBe(3));
    expect(screen.getAllByTestId("game-row").map((r) => within(r).getByTestId("row-score").textContent)).toEqual(["0 – 2", "1 – 1", "2 – 0"]);
  });

  it("filtros: Jogados e Próximos", async () => {
    renderAt();
    await screen.findByTestId("game-next");
    // padrão (mockup): "Próximos" — destaque do próximo jogo + os outros que faltam
    expect(screen.getAllByTestId("filter-next")[0].getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByTestId("game-row").length).toBe(1);
    fireEvent.click(screen.getAllByTestId("filter-done")[0]);
    await waitFor(() => expect(screen.getAllByTestId("game-result").length).toBe(3));
    expect(screen.queryByTestId("game-next")).toBeNull();
    fireEvent.click(screen.getAllByTestId("filter-next")[0]);
    await waitFor(() => expect(screen.queryAllByTestId("game-result").length).toBe(0));
    expect(screen.getByTestId("game-next")).toBeTruthy();
  });

  it("endereço sem campeonato ou erro do servidor: mostra mensagem amigável e não quebra", async () => {
    state.payload = { error: "campeonato não encontrado" };
    renderAt();
    expect(await screen.findByText("clube.error")).toBeTruthy();
    expect(screen.queryByTestId("club-summary")).toBeNull();
  });

  it("endereço malformado (sem liga/temporada) não chama o servidor", async () => {
    renderAt("/clube/142");
    expect(await screen.findByText("clube.error")).toBeTruthy();
    expect(state.invokes.length).toBe(0);
  });

  it("utilitários: rodada curta e resultado pelo ponto de vista do time", () => {
    expect(roundLabel("Regular Season - 33")).toBe("R33");
    expect(roundLabel("Round of 16")).toBe("Round of 16");
    expect(roundLabel("Quarter-finals of the competition")).toBe("Quarter-final…");
    expect(roundLabel(null)).toBe("");
    const game: any = g(1, 1, 142, 10, 1, 3, "FT", 1);
    expect(resultFor(game, 142)).toBe("D");
    expect(resultFor(game, 10)).toBe("V");
    expect(resultFor(g(2, 2, 1, 2, null, null, "NS", 2) as any, 1)).toBeNull();
  });

  it("abas: Jogos e Elenco; o elenco só é buscado quando a aba é aberta", async () => {
    renderAt();
    await screen.findByTestId("club-summary");
    // Série B (liga 72) já confere se há play-off de acesso (para mostrar a aba PLAY-OFF); o elenco ainda não foi pedido
    expect(state.invokes.map((i) => i.name)).not.toContain("club-squad");
    fireEvent.click(screen.getByText("clube.tab_squad"));
    expect(await screen.findByTestId("squad")).toBeTruthy();
    expect(state.invokes.map((i) => i.name)).toContain("club-squad");
    expect(state.invokes.filter((i) => i.name === "club-squad").length).toBe(1);
    fireEvent.click(screen.getByText("clube.tab_games"));
    await waitFor(() => expect(screen.queryByTestId("tab-elenco")).toBeNull());
  });

  it("endereço com ?aba=elenco já abre no elenco", async () => {
    renderAt("/clube/142?liga=72&temp=2026&aba=elenco");
    expect(await screen.findByTestId("squad")).toBeTruthy();
  });

  it("pesquisar outro clube: a lupa abre a busca em tela cheia, que abre o clube escolhido na mesma aba", async () => {
    renderAt("/clube/142?liga=72&temp=2026&aba=chances");
    await screen.findByTestId("club-summary");
    expect(screen.queryByTestId("search-sheet")).toBeNull();
    fireEvent.click(screen.getByTestId("club-search-toggle"));
    expect(screen.getByTestId("search-sheet").getAttribute("data-tab")).toBe("chances"); // continua na aba Chances
  });

  it("ordem dos jogos: os que faltam primeiro (do mais próximo ao mais distante) e os já realizados por último, do mais recente ao mais antigo", async () => {
    renderAt();
    await screen.findByTestId("club-summary");
    fireEvent.click(screen.getAllByTestId("filter-all")[0]);
    const rows = screen.getAllByTestId(/^game-(next|row)$/).map((e) => e.textContent || "");
    expect(rows.length).toBe(5);
    expect(rows[0]).toContain("Time 13"); // ao vivo agora
    expect(rows[1]).toContain("Time 14"); // próximo jogo marcado
    expect(rows[2]).toContain("Time 12"); // último jogo realizado
    expect(rows[3]).toContain("Time 11");
    expect(rows[4]).toContain("Time 10"); // o mais antigo por último
    const heads = screen.getAllByTestId("games-head").map((e) => e.textContent);
    expect(heads).toEqual(["clube.upcoming", "clube.played"]);
  });

  it("casa/fora aparece em pílula legível (Casa em laranja, Fora em cinza claro; nunca verde), no destaque e em cada jogo", async () => {
    renderAt();
    await screen.findByTestId("club-summary");
    const v = screen.getByTestId("game-venue");
    expect(v.textContent).toBe("clube.home"); // ao vivo: Vila em casa
    expect(v.className).toContain("text-hc-orange-soft");
    const row = screen.getAllByTestId("row-side")[0];
    expect(row.textContent).toBe("jogos.away"); // próximo: fora
    expect(row.className).toContain("text-hc-text-2");
  });

  it("jogo em andamento: o topo mostra a projeção ao vivo (pontos e jogos com o placar de agora) com o aviso AO VIVO", async () => {
    state.payload = { ...payload(), liveSummary: { played: 4, win: 2, draw: 1, lose: 1, goalsFor: 5, goalsAgainst: 4, goalsDiff: 1, points: 7, pct: 58, form: ["E", "D", "V", "V"] } };
    renderAt();
    const sumEl = await screen.findByTestId("club-summary");
    expect(screen.getByTestId("summary-live")).toBeTruthy();
    expect(sumEl.textContent).toContain("7"); // pontos projetados (eram 4)
    expect(sumEl.textContent).toContain("4"); // jogos (eram 3)
    expect(screen.getAllByText(/58%/).length).toBeGreaterThan(0);
  });

  it("sem jogo em andamento: nada de aviso AO VIVO e vale o resumo oficial", async () => {
    renderAt();
    const sumEl = await screen.findByTestId("club-summary");
    expect(screen.queryByTestId("summary-live")).toBeNull();
    expect(sumEl.textContent).toContain("4");
  });

  it("botão 'Meu clube': aparece só quando está vendo outro clube e leva de volta ao clube do coração", async () => {
    state.viewed = { heartClubName: "Flamengo", heartClubId: 127 };
    state.standings = {
      team: { id: 127, name: "Flamengo", logo: null },
      competitions: [
        { leagueId: 13, season: 2026, leagueName: "CONMEBOL Libertadores", country: "World", standings: new Array(32).fill(0) },
        { leagueId: 71, season: 2026, leagueName: "Serie A", country: "Brazil", standings: new Array(20).fill(0) },
      ],
    };
    renderAt("/clube/142?liga=72&temp=2026&aba=chances");
    await screen.findByTestId("club-summary");
    fireEvent.click(screen.getByTestId("club-heart-btn"));
    await waitFor(() => expect(state.invokes.some((i) => i.name === "club-season" && i.body.teamId === 127 && i.body.leagueId === 71)).toBe(true));
    expect(state.invokes.some((i) => i.name === "league-standings" && i.body.clubName === "Flamengo" && i.body.teamId === 127)).toBe(true);
  });

  it("botão 'Meu clube' não aparece na página do próprio clube do coração nem sem time do coração", async () => {
    state.viewed = { heartClubName: "Vila Nova", heartClubId: 142 };
    const first = renderAt();
    await screen.findByTestId("club-summary");
    expect(screen.queryByTestId("club-heart-btn")).toBeNull();
    first.unmount();
    state.viewed = { heartClubName: null, heartClubId: null };
    renderAt();
    await screen.findByTestId("club-summary");
    expect(screen.queryByTestId("club-heart-btn")).toBeNull();
  });

  it("topo não estica no computador: fica na largura do conteúdo (max-w-container), com o resumo dentro do topo", async () => {
    renderAt();
    await screen.findByTestId("club-summary");
    const hero = screen.getByTestId("club-hero");
    expect(hero.parentElement!.className).toContain("max-w-container");
    expect(screen.getByTestId("club-hero-inner").contains(screen.getByTestId("club-summary"))).toBe(true);
  });

  it("no outro clube: 'Ir para o meu clube' com largura própria; no clube do coração: pílula 'Seu clube do coração'", async () => {
    state.viewed = { heartClubName: "Flamengo", heartClubId: 127 };
    const first = renderAt();
    await screen.findByTestId("club-summary");
    const btn = screen.getByTestId("club-heart-btn");
    expect(btn.textContent).toBe("clube.go_my_club");
    expect(btn.className).not.toContain("flex-1");
    expect(screen.queryByTestId("club-heart-pill")).toBeNull();
    first.unmount();
    state.viewed = { heartClubName: "Vila Nova", heartClubId: 142 };
    renderAt();
    expect((await screen.findByTestId("club-heart-pill")).textContent).toBe("clube.heart_club");
  });

  it("resumo com os nomes por inteiro (Pontos, Jogos, Vitórias, Empates, Derrotas, Saldo), forma recente e aproveitamento", async () => {
    renderAt();
    const sumEl = await screen.findByTestId("club-summary");
    for (const k of ["pts_full", "j_full", "v_full", "e_full", "d_full", "sg_full"]) expect(sumEl.textContent).toContain(`clube.${k}`);
    expect(screen.getByTestId("club-form").textContent).toBe("VED");
    expect(screen.getByTestId("club-pct").textContent).toContain("44%");
  });

  it("FICHA DO CLUBE: cores, apelido, fundação, cidade, estádio com capacidade, competição, time feminino e 'Corrigir'", async () => {
    state.viewed = { heartClubName: "Vila Nova", heartClubId: 142 };
    renderAt();
    const ficha = await screen.findByTestId("club-ficha");
    await waitFor(() => expect(within(ficha).getByTestId("ficha-apelido").textContent).toContain("Tigrão"));
    expect(within(ficha).getByTestId("ficha-mascote").textContent).toContain("Tigre"); // mascote separado do apelido
    expect(within(ficha).getByTestId("ficha-colors").children.length).toBe(2);
    expect(within(ficha).getByTestId("ficha-fundacao").textContent).toContain("1943");
    expect(within(ficha).getByTestId("ficha-cidade").textContent).toContain("Goiânia, GO");
    expect(within(ficha).getByTestId("ficha-estadio").textContent).toContain("Estádio OBA");
    expect(within(ficha).getByTestId("ficha-estadio").textContent).toContain("11.788");
    expect(within(ficha).getByTestId("ficha-competicao").textContent).toContain("Serie B");
    expect(within(ficha).getByTestId("ficha-feminino").textContent).toContain("ficha.yes");
    expect(within(ficha).getByTestId("ficha-fix").getAttribute("href")).toBe("/correcao");
  });

  it("na página de outro clube não existe 'Corrigir': o torcedor só corrige o clube do coração", async () => {
    state.viewed = { heartClubName: "Flamengo", heartClubId: 127 };
    renderAt();
    const ficha = await screen.findByTestId("club-ficha");
    expect(within(ficha).queryByTestId("ficha-fix")).toBeNull();
  });

  it("estádio que já começa com 'Estádio' não repete a palavra no topo", async () => {
    renderAt();
    expect((await screen.findByTestId("club-stadium")).textContent).toBe("Estádio OBA");
  });

  it("celular: mostra 5 jogos e 'Ver os N jogos' abre o resto", async () => {
    state.payload = { ...payload(), games: Array.from({ length: 8 }, (_, i) => g(10 + i, i + 1, i % 2 ? 142 : 20 + i, i % 2 ? 20 + i : 142, null, null, "NS", i + 1)) };
    renderAt();
    await screen.findByTestId("club-summary");
    const rows = screen.getAllByTestId("game-row");
    expect(rows.length).toBe(7); // 1 no destaque + 7 na lista
    expect(rows.filter((r) => r.className.includes("max-lg:hidden")).length).toBe(2);
    fireEvent.click(screen.getByTestId("see-all-games"));
    expect(screen.getAllByTestId("game-row").filter((r) => r.className.includes("max-lg:hidden")).length).toBe(0);
  });

  it("trocar de aba com o menu à vista NÃO mexe na rolagem (a página fica onde está)", async () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderAt();
    await screen.findByTestId("club-summary");
    spy.mockClear();
    fireEvent.click(screen.getByText("clube.tab_chances"));
    fireEvent.click(screen.getByText("clube.tab_squad"));
    expect(spy).not.toHaveBeenCalled();
    expect(screen.getByTestId("club-tab-panel").className).toContain("min-h-[100svh]");
    spy.mockRestore();
  });

  it("menu já fora da tela (rolou fundo): desliza só até o menu, nunca até o topo", async () => {
    const spy = vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    renderAt();
    await screen.findByTestId("club-summary");
    const nav = screen.getByTestId("club-tabs");
    vi.spyOn(nav, "getBoundingClientRect").mockReturnValue({ top: -300 } as DOMRect);
    Object.defineProperty(window, "scrollY", { value: 900, configurable: true });
    spy.mockClear();
    fireEvent.click(screen.getByText("clube.tab_chances"));
    expect(spy).toHaveBeenCalledWith({ top: 588, left: 0, behavior: "smooth" });
    Object.defineProperty(window, "scrollY", { value: 0, configurable: true });
    spy.mockRestore();
  });
});

// ── Aba PLAY-OFF (Série B 2026: 3º × 6º e 4º × 5º) ─────────────────────────────────────────────────────────
describe("Página do clube — aba PLAY-OFF", () => {
  const leg = (homeId: number, awayId: number) => ({ homeId, awayId, date: "2026-11-21T21:00:00+00:00", status: "NS", gh: null, ga: null, pH: 0.42, pD: 0.29, pA: 0.29 });
  const t6 = (id: number, name: string, position: number, points: number) => ({
    id, name, logo: null, position, points, played: 38, remaining: 0, dist: [0, 0, 0, 0, 0, 0].map((_, i) => (i + 1 === position ? 1 : 0)),
    expPoints: points, p10: points, p90: points, title: 0, zoneProb: {}, difficulty: 50, strength: 80, homePpg: 2, win: 15, gf: 50, ga: 40,
  });
  const prognosis = (withPlayoff: boolean) => ({
    supported: true,
    league: { id: 72, season: 2026, name: "Serie B" },
    groups: [
      {
        group: null,
        teams: [t6(1, "Novo FC", 1, 73), t6(2, "Juve FC", 2, 71), t6(142, "Vila Nova", 3, 66), t6(4, "Forta FC", 4, 65), t6(5, "Crici FC", 5, 62), t6(6, "Atle FC", 6, 61)],
        zones: [{ label: "Promotion", positions: [1, 2] }, { label: "Promotion Play-offs", positions: [3, 4, 5, 6] }],
        cutMedian: [73, 71, 66, 65, 62, 61],
        remaining: [],
        ...(withPlayoff
          ? { playoff: { series: [
              { seeds: [3, 6], betterId: 142, worseId: 6, pBetter: 0.61, pWorse: 0.39, decided: false, leg1: leg(6, 142), leg2: leg(142, 6) },
              { seeds: [4, 5], betterId: 4, worseId: 5, pBetter: 0.65, pWorse: 0.35, decided: false, leg1: leg(5, 4), leg2: leg(4, 5) },
            ] } }
          : {}),
        meta: { sims: 1000, finishedGames: 380, remainingGames: 0, minPlayed: 38, rule: "br" },
      },
    ],
  });
  // a mesma resposta de "league-prognosis" serve a Clube.tsx e às abas; o resto do mock devolve a temporada do clube
  const useBoth = (withPlayoff: boolean) => {
    const club = payload();
    state.payload = new Proxy(club, { get: (t: any, k) => (k === "groups" || k === "supported" ? (prognosis(withPlayoff) as any)[k] : t[k]) });
  };

  beforeEach(() => {
    clearPrognosisCache();
    state.error = null;
    state.invokes = [];
    state.viewed = null;
  });

  it("campeonato com play-off já definido: aparece a aba PLAY-OFF junto de Jogos, Chances, Simular e Elenco", async () => {
    useBoth(true);
    renderAt();
    await screen.findByTestId("club-summary");
    expect(await screen.findByText("clube.tab_playoff")).toBeTruthy();
    for (const k of ["clube.tab_games", "clube.tab_chances", "clube.tab_sim", "clube.tab_squad"]) expect(screen.getByText(k)).toBeTruthy();
  });

  it("a aba mostra a tabela com os 4 clubes e a chance de subir de cada um (61%, 39%, 65%, 35%)", async () => {
    useBoth(true);
    renderAt();
    await screen.findByTestId("club-summary");
    fireEvent.click(await screen.findByText("clube.tab_playoff"));
    const box = await screen.findByTestId("tab-playoff");
    const table = await within(box).findByTestId("playoff-table");
    expect(within(table).getAllByTestId("po-row").length).toBe(4);
    expect(within(table).getAllByTestId("po-row-pct").map((e) => e.textContent)).toEqual(["61%", "39%", "65%", "35%"]);
    expect(within(box).getByTestId("chances-playoff")).toBeTruthy(); // e o detalhe de cada disputa logo abaixo
  });

  it("endereço com ?aba=playoff já abre nessa aba", async () => {
    useBoth(true);
    renderAt("/clube/142?liga=72&temp=2026&aba=playoff");
    expect(await screen.findByTestId("tab-playoff")).toBeTruthy();
  });

  it("campeonato SEM play-off definido (ainda em pontos corridos, ou outro campeonato): a aba não aparece", async () => {
    useBoth(false);
    renderAt();
    await screen.findByTestId("club-summary");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByText("clube.tab_playoff")).toBeNull();
    // outro campeonato (sem formato de play-off cadastrado): nem consulta a probabilidade só por causa da aba
    clearPrognosisCache();
    state.invokes = [];
    state.payload = { ...payload(), league: { id: 71, season: 2026, name: "Serie A", logo: "", country: "Brazil" } };
    renderAt("/clube/142?liga=71&temp=2026");
    await waitFor(() => expect(state.invokes.map((i) => i.name)).toContain("club-season"));
    expect(state.invokes.map((i) => i.name)).not.toContain("league-prognosis");
  });
});
