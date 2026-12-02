// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const state: { rows: any[]; symp: any[]; numbers: boolean; heart: string } = { rows: [], symp: [], numbers: false, heart: "Vila Nova" };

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
    rpc: (name: string) => {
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
    state.rows = [row("Vila Nova", 10), row("Goias", 9), row("Atletico Goianiense", 9), row("Flamengo", 9), row("Outros", 30)];
  });

  it("cada clube mostra a fatia dos votos do recorte (67 votos: Vila Nova 10 = 15%), no pódio e na lista", async () => {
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

  it("lista cheia (50 clubes ou mais): não mostra porcentagem, porque o total real não é conhecido", async () => {
    state.rows = Array.from({ length: 50 }, (_, i) => row(`Clube ${i}`, 5));
    renderIt();
    await waitFor(() => expect(screen.getAllByText(/Clube 0/).length).toBeGreaterThan(0));
    for (const el of screen.getAllByTestId("row-share")) expect(el.textContent).toBe("");
    expect(screen.queryByTestId("share-note")).toBeNull();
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
    await screen.findByTestId("leaders-podium");
    expect(screen.queryByText(/ranking\.table\.votes_label/)).toBeNull();
    expect(screen.queryByText(/ranking\.position\.votes/)).toBeNull();
    expect(screen.getAllByTestId("row-share")[0].textContent).toBe("28%"); // 30 de 106
    expect(screen.getByTestId("my-share").textContent).toBe("14%"); // posição e fatia do Vila Nova
  });

  it("com permissão (admin/master ou censo > 10.000) os números aparecem", async () => {
    state.numbers = true;
    renderIt();
    await screen.findByTestId("leaders-podium");
    expect(screen.getAllByText(/ranking\.table\.votes_label/).length).toBeGreaterThan(0);
  });

  it("pódio: os 3 primeiros de verdade, 1º no meio (ordem visual 2º-1º-3º)", async () => {
    renderIt();
    const slots = await screen.findAllByTestId("podium-slot");
    expect(slots.map((s) => s.getAttribute("data-place"))).toEqual(["1", "2", "3"]);
    expect(slots.map((s) => (s as HTMLElement).style.order)).toEqual(["2", "1", "3"]);
    expect(within(slots[0]).getByText(/Flamengo/)).toBeTruthy();
    expect(within(slots[1]).getByText(/Corinthians/)).toBeTruthy();
    expect(within(slots[2]).getByText(/Palmeiras/)).toBeTruthy();
  });

  it("a lista começa no 4º e o time do torcedor fica destacado ('seu time')", async () => {
    renderIt();
    const mine = await screen.findByTestId("my-row");
    expect(mine.textContent).toContain("Vila Nova");
    expect(mine.textContent).toContain("ranking.new.your_team");
    expect(mine.textContent).toContain("4º");
    expect(screen.getAllByTestId("rank-row").map((r) => r.textContent)).toEqual([expect.stringContaining("Goias"), expect.stringContaining("Vasco")]);
  });

  it("banner do time: posição, subida na semana e a fatia; 'Falta pouco para passar o' o clube logo acima", async () => {
    renderIt();
    const banner = await screen.findByTestId("team-hero-banner");
    expect(within(banner).getByTestId("team-hero-title").textContent).toBe("Vila Nova");
    const stats = within(banner).getAllByTestId("team-hero-stat").map((s) => s.textContent);
    expect(stats[0]).toContain("4º");
    expect(stats.join(" ")).toContain("▲");
    expect(screen.getByTestId("goal-line").textContent).toContain("ranking.new.close_to");
    expect(screen.getByTestId("goal-line").textContent).toContain("Palmeiras");
    expect(within(banner).getByTestId("team-hero-stripes")).toBeTruthy(); // as 3 listras
  });

  it("líder do ranking: mensagem de quem lidera", async () => {
    state.rows = [row("Vila Nova", 30), row("Goias", 10)];
    renderIt();
    await waitFor(() => expect(screen.getByTestId("goal-line").textContent).toContain("ranking.new.leader_msg"));
  });

  it("abas Coração | Simpatia: Simpatia mostra os clubes mais escolhidos como simpatia", async () => {
    state.symp = [{ club: "Goias", votes: 8 }, { club: "Vasco", votes: 5 }, { club: "Santos", votes: 2 }];
    renderIt();
    await screen.findByTestId("leaders-podium");
    fireEvent.click(screen.getByTestId("tab-sympathy"));
    await waitFor(() => expect(within(screen.getAllByTestId("podium-slot")[0]).getByText(/Goias/)).toBeTruthy());
    expect(screen.queryByTestId("region-pills")).toBeNull(); // simpatia é mundial
    fireEvent.click(screen.getByTestId("tab-heart"));
    await waitFor(() => expect(within(screen.getAllByTestId("podium-slot")[0]).getByText(/Flamengo/)).toBeTruthy());
  });

  it("regiões: Mundo e o país do torcedor; trocar a região recarrega o ranking", async () => {
    renderIt();
    expect(await screen.findByTestId("pill-global")).toBeTruthy();
    expect(screen.getByTestId("pill-country")).toBeTruthy();
    fireEvent.click(screen.getByTestId("pill-global"));
    await screen.findByTestId("leaders-podium");
  });

  it("'Ver todos os clubes' abre a lista inteira e 'Ver menos' recolhe", async () => {
    state.rows = Array.from({ length: 20 }, (_, i) => row(`Clube ${i + 1}`, 100 - i));
    renderIt();
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(6));
    fireEvent.click(screen.getByTestId("see-all"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(17));
    fireEvent.click(screen.getByTestId("see-all"));
    await waitFor(() => expect(screen.getAllByTestId("rank-row").length).toBe(6));
  });

  it("o ranking é aberto a todos: não pede profissão antes", async () => {
    renderIt();
    await screen.findByTestId("leaders-podium");
    expect(screen.queryByText(/profiss/i)).toBeNull();
  });
});
