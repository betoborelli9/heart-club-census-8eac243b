// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const state: { rows: any[]; symp: any[]; sympPos: Record<number, any[]> | null; numbers: boolean; heart: string } = { rows: [], symp: [], sympPos: null, numbers: false, heart: "Vila Nova" };

const chain = (data: any = null): any => {
  // qualquer método encadeado (select, eq, not, in, order...) devolve o mesmo objeto; no fim, a consulta resolve vazia
  const base: any = {
    maybeSingle: () => Promise.resolve({ data, error: null }),
    then: (res: any, rej: any) => Promise.resolve({ data: [], error: null }).then(res, rej),
  };
  const self: any = new Proxy(base, { get: (t, k) => (k in t ? t[k] : () => self) });
  return self;
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => chain(),
    rpc: (name: string, args?: any) => {
      // função nova por posição: sem state.sympPos, simula banco antigo (função ainda não existe)
      if (name === "get_sympathy_ranking_pos")
        return Promise.resolve(state.sympPos ? { data: state.sympPos[args?.p_position ?? 0] ?? [], error: null } : { data: null, error: { code: "PGRST202" } });
      if (name === "get_ranking_with_growth") return Promise.resolve({ data: state.rows, error: null });
      if (name === "get_sympathy_ranking") return Promise.resolve({ data: state.symp, error: null });
      return Promise.resolve({ data: [], error: null });
    },
    functions: { invoke: () => Promise.resolve({ data: null, error: null }) },
    channel: () => ({ on: () => ({ subscribe: () => ({}) }), subscribe: () => ({}) }),
    removeChannel: () => {},
  },
}));
vi.mock("@/contexts/UserContext", () => ({ useUser: () => ({ user: { id: "u1" }, profile: {}, signOut: () => {} }) }));
vi.mock("@/contexts/ViewedClubContext", () => ({
  useViewedClub: () => ({ viewedClubName: state.heart, setViewedClubName: () => {}, heartClubName: "Vila Nova", isViewingHeart: state.heart === "Vila Nova" }),
}));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt", changeLanguage: () => {} }),
}));
vi.mock("@/hooks/useVoteNumbers", () => ({ useVoteNumbers: () => state.numbers }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: () => {} }) }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/LanguageSwitcher", () => ({ default: () => null }));
vi.mock("@/components/notifications/NotificationBell", () => ({ NotificationBell: () => null }));
vi.mock("@/components/dashboard/ShareTropaModal", () => ({ default: () => null }));
vi.mock("@/components/dashboard/RivalsColumn", () => ({ default: () => null }));
vi.mock("@/components/stats/RaioXTorcida", () => ({ default: () => null }));
vi.mock("@/components/hc/ClubSearchSheet", () => ({ ClubSearchSheet: () => null, roundBtn: "" }));
vi.mock("@/components/SocioEconomicGate", () => ({ default: ({ children }: any) => <>{children}</> }));
vi.mock("@/lib/search-clubs", () => ({ searchClubsWithFallback: () => Promise.resolve([]) }));

import Stats from "./Stats";

const row = (club: string, votes: number, growth_7d = 0) => ({ club, votes, growth_24h: 0, growth_7d });
const renderIt = () =>
  render(
    <MemoryRouter>
      <Stats />
    </MemoryRouter>,
  );

describe("Ranking: porcentagem dos votos do Heart Club", () => {
  beforeEach(() => {
    state.numbers = false;
    state.heart = "Vila Nova";
    state.symp = [];
    state.sympPos = null;
    state.rows = [row("Vila Nova", 10), row("Goias", 9), row("Atletico Goianiense", 9), row("Flamengo", 9), row("Outros", 30)];
  });

  it("cada clube mostra a fatia dos votos do recorte (67 votos: Vila Nova 10 = 15%), na lista", async () => {
    renderIt();
    await waitFor(() => expect(screen.getAllByTestId("row-share").length).toBe(5));
    const shares = screen.getAllByTestId("row-share").map((e) => e.textContent);
    expect(shares[0]).toBe("15%");
    expect(shares[1]).toBe("13%");
  });

  it("a nota explica que é a fatia dos votos do Heart Club, não da torcida do futebol", async () => {
    renderIt();
    const note = await screen.findByTestId("share-note");
    expect(note.textContent).toContain("ranking.share_hint");
  });

  it("a posição do clube do torcedor também mostra a fatia", async () => {
    renderIt();
    await waitFor(() => expect(screen.getByTestId("my-share").textContent).toBe("15%"));
  });

  it("lista completa (todos os clubes votados): mostra porcentagem com o total real, mesmo passando de 50", async () => {
    state.rows = Array.from({ length: 50 }, (_, i) => row(`Clube ${i}`, 5));
    renderIt();
    await waitFor(() => expect(screen.getAllByText(/Clube 0/).length).toBeGreaterThan(0));
    for (const el of screen.getAllByTestId("row-share")) expect(el.textContent).toBe("2%"); // 5 de 250
    expect(await screen.findByTestId("share-note")).toBeTruthy();
  });
});

describe("Ranking: visual novo", () => {
  beforeEach(() => {
    state.numbers = false;
    state.heart = "Vila Nova";
    state.symp = [];
    state.rows = [row("Flamengo", 30, 3), row("Corinthians", 25, 2), row("Palmeiras", 20), row("Vila Nova", 15, 8), row("Goias", 10), row("Vasco", 6)];
  });

  it("números de votos ESCONDIDOS até o censo passar de 10.000 (só porcentagem e posição)", async () => {
    renderIt();
    await screen.findByTestId("rank-list");
    expect(screen.queryAllByTestId("row-votes").length).toBe(0);
    expect(screen.queryByText(/ranking\.new\.votes/)).toBeNull();
    expect(screen.queryByText(/ranking\.new\.grow_/)).toBeNull(); // "+8 na semana" também é número de votos
    expect(screen.getAllByTestId("row-share")[0].textContent).toBe("28%"); // 30 de 106
    expect(screen.getByTestId("my-share").textContent).toBe("14%"); // fatia do Vila Nova
    expect(screen.getByTestId("hero-line").textContent).not.toMatch(/votes/);
  });

  it("com permissão (admin/master ou censo > 10.000) os números aparecem: votos na lista, no topo e o crescimento", async () => {
    state.numbers = true;
    renderIt();
    await screen.findByTestId("rank-list");
    expect(screen.getAllByTestId("row-votes")[0].textContent).toBe("30");
    expect(screen.getByTestId("hero-line").textContent).toContain('ranking.new.votes:{"count":15}');
    expect(screen.getByTestId("rank-hero").textContent).toContain('ranking.new.grow_week:{"n":8}');
  });

  it("pódio com os 3 primeiros e lista do 4º em diante, com o time do torcedor destacado", async () => {
    renderIt();
    const mine = await screen.findByTestId("my-row");
    expect(mine.textContent).toContain("Vila Nova");
    expect(mine.textContent).toContain("ranking.new.your_team");
    expect(mine.textContent).toMatch(/^4/);
    expect(screen.getAllByTestId("rank-row").map((r) => r.textContent)).toEqual([
      expect.stringMatching(/^Flamengo.*1º$/),
      expect.stringMatching(/^Corinthians.*2º$/),
      expect.stringMatching(/^Palmeiras.*3º$/),
      expect.stringContaining("Goiás"), // nome com acento
      expect.stringContaining("Vasco"),
    ]);
    const podium = within(screen.getByTestId("rank-podium"));
    expect(podium.getAllByTestId("rank-row").map((r) => r.getAttribute("data-place"))).toEqual(["1", "2", "3"]);
    // pódio e lista vêm antes do cartão do time
    expect(screen.getByTestId("rank-list").compareDocumentPosition(screen.getByTestId("rank-hero")) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("empate: mesma posição e 'empate' (nunca 2, 3, 4 para quem tem os mesmos votos)", async () => {
    state.rows = [row("Vila Nova", 23), row("Rio Verde", 12), row("Flamengo", 12), row("Goias", 12), row("Atletico Goianiense", 11)];
    renderIt();
    await screen.findByTestId("my-row");
    const rows = screen.getAllByTestId("rank-row").map((r) => r.textContent || "");
    expect(rows.slice(0, 2).every((r) => r.endsWith("2º") && r.includes("ranking.new.tie"))).toBe(true); // no pódio
    expect(rows[2]).toMatch(/^2.*ranking\.new\.tie/); // na lista
    expect(rows[3]).toMatch(/^5/);
    expect(rows[3]).not.toContain("ranking.new.tie");
  });

  it("topo na cor do clube com as 3 listras: '#4', o recorte e 'subiu na semana'; metas: passar o clube logo acima", async () => {
    renderIt();
    const hero = await screen.findByTestId("rank-hero");
    expect(within(hero).getByTestId("hero-pos").textContent).toBe("#4");
    expect(within(hero).getByTestId("rank-hero-stripes")).toBeTruthy();
    expect(within(hero).getByTestId("hero-week").textContent).toContain("ranking.new.pos_week_up");
    expect(within(hero).getByTestId("hero-pill").textContent).toBe("ranking.new.hero_fight");
    expect(screen.getByTestId("goal-line").textContent).toContain("ranking.new.close_to");
    expect(screen.getByTestId("goal-line").textContent).toContain("Palmeiras");
  });

  it("líder do ranking: 'Domínio absoluto' e a meta de defender a liderança", async () => {
    state.rows = [row("Vila Nova", 30), row("Goias", 10)];
    renderIt();
    await waitFor(() => expect(screen.getByTestId("goal-line").textContent).toContain("ranking.new.leader_msg"));
    expect(screen.getByTestId("hero-pill").textContent).toBe("ranking.new.hero_lead");
    expect(screen.getByTestId("hero-pos").textContent).toBe("#1");
  });

  it("1º empatado não é 'Domínio absoluto'", async () => {
    state.rows = [row("Goias", 30), row("Vila Nova", 30), row("Vasco", 10)];
    renderIt();
    await waitFor(() => expect(screen.getByTestId("hero-pos").textContent).toBe("#1"));
    expect(screen.getByTestId("hero-pill").textContent).toBe("ranking.new.hero_podium");
  });

  it("Coração | Simpatia: Simpatia mostra os clubes mais escolhidos como simpatia", async () => {
    state.symp = [{ club: "Santos", votes: 8 }, { club: "Vasco", votes: 5 }, { club: "Bahia", votes: 2 }];
    renderIt();
    await screen.findByTestId("rank-list");
    fireEvent.click(screen.getByTestId("tab-sympathy"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Santos"));
    expect(screen.queryByTestId("region-pills")).toBeNull(); // simpatia é mundial
    fireEvent.click(screen.getByTestId("tab-heart"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Flamengo"));
  });

  it("recortes Global e País; trocar o recorte recarrega o ranking", async () => {
    renderIt();
    expect(await screen.findByTestId("pill-global")).toBeTruthy();
    expect(screen.getByTestId("pill-country").textContent).toBe("ranking.scope.country");
    fireEvent.click(screen.getByTestId("pill-global"));
    await screen.findByTestId("rank-list");
  });

  it("'Ranking completo' abre a lista inteira e 'Ver menos' recolhe", async () => {
    state.rows = Array.from({ length: 20 }, (_, i) => row(`Clube ${i + 1}`, 100 - i));
    renderIt();
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(10));
    expect(screen.getByTestId("full-ranking").textContent).toBe('ranking.new.full_btn:{"n":20}');
    fireEvent.click(screen.getByTestId("full-ranking"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(20));
    fireEvent.click(screen.getByTestId("full-ranking"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(10));
  });

  it("o ranking é aberto a todos: não pede profissão antes", async () => {
    renderIt();
    await screen.findByTestId("rank-list");
    expect(screen.queryByText(/profiss/i)).toBeNull();
  });
  it("Simpatia por posição: Todas, 2º, 3º, 4º e 5º time (cada um com sua lista)", async () => {
    state.sympPos = { 0: [{ club: "Santos", votes: 8 }, { club: "Vasco", votes: 5 }], 1: [{ club: "Vasco", votes: 3 }], 4: [{ club: "Bahia", votes: 1 }] };
    renderIt();
    await screen.findByTestId("rank-list");
    fireEvent.click(screen.getByTestId("tab-sympathy"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Santos"));
    expect(screen.getByTestId("symp-pos-1").textContent).toBe('ranking.new.symp_pos:{"n":2}');
    fireEvent.click(screen.getByTestId("symp-pos-1"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Vasco"));
    fireEvent.click(screen.getByTestId("symp-pos-4"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Bahia"));
    expect(screen.getByTestId("symp-pos-hint").textContent).toBe('ranking.new.symp_hint_pos:{"n":5}');
  });

  it("sem a função nova no banco, Simpatia continua como antes (sem as posições)", async () => {
    state.sympPos = null;
    state.symp = [{ club: "Santos", votes: 8 }];
    renderIt();
    await screen.findByTestId("rank-list");
    fireEvent.click(screen.getByTestId("tab-sympathy"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("Santos"));
    expect(screen.queryByTestId("symp-pos")).toBeNull();
  });

  it("'Ranking completo' mostra todos os clubes e acha o time pequeno pela busca", async () => {
    state.rows = Array.from({ length: 30 }, (_, i) => row(i === 27 ? "Goiatuba EC" : `Clube ${i + 1}`, 100 - i));
    renderIt();
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(10));
    expect(screen.queryByTestId("full-find")).toBeNull();
    fireEvent.click(screen.getByTestId("full-ranking"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(30));
    fireEvent.change(screen.getByTestId("full-find"), { target: { value: "goiatuba" } });
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(1));
    expect(screen.getAllByTestId("rank-row")[0].textContent).toContain("28"); // a posição real dele no ranking
    fireEvent.change(screen.getByTestId("full-find"), { target: { value: "zzz" } });
    await screen.findByTestId("full-none");
    fireEvent.click(screen.getByTestId("full-ranking"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(10));
  });

  it("botão Compartilhar (imagem) aparece ao lado de Copiar ranking", async () => {
    renderIt();
    await screen.findByTestId("rank-copy");
    expect(screen.getByTestId("table-share")).toBeTruthy();
  });
});
