// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

// Design novo (mockup aprovado, tela 03): card "Voto registrado!" na cor predominante do time do coração (nunca verde no
// Vila Nova), 4 vagas iguais, busca, "Sugestões" com "+ Adicionar"
// (com confirmação, porque a escolha é definitiva) e "Ir para o meu painel".
const state = { profile: null as any, simActive: false, saved: [] as string[], ranking: [] as any[] };
const saveSympathy = vi.fn(async (_uid: string, club: any) => {
  state.saved = [...state.saved, club.name];
  return state.saved;
});
const setSimSympathies = vi.fn();

const clubRows = [
  { id: 1, nome: "Flamengo", nome_curto: "FLA", api_id: "127", escudo_url: "x/127.png", cor_primaria: "#C60C30", cor_secundaria: "#000000" },
  { id: 2, nome: "Goias", nome_curto: "GOI", api_id: "151", escudo_url: "x/151.png", cor_primaria: "#006633", cor_secundaria: "#FFFFFF" },
  { id: 3, nome: "Corinthians", nome_curto: "COR", api_id: "131", escudo_url: "x/131.png", cor_primaria: "#FFFFFF", cor_secundaria: "#000000" },
  { id: 4, nome: "Palmeiras", nome_curto: "PAL", api_id: "121", escudo_url: "x/121.png", cor_primaria: "#006437", cor_secundaria: "#FFFFFF" },
  { id: 5, nome: "Vasco DA Gama", nome_curto: "VAS", api_id: "133", escudo_url: "x/133.png", cor_primaria: "#000000", cor_secundaria: "#FFFFFF" },
  { id: 6, nome: "Vila Nova", nome_curto: "VIL", api_id: "144", escudo_url: "x/144.png", apelido: "Tigrão", mascote: "Tigre", cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" },
];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (name: string) => Promise.resolve({ data: name === "get_sympathy_ranking" ? state.ranking : null, error: null }),
    from: () => ({
      select: () => ({
        in: (_c: string, names: string[]) => Promise.resolve({ data: clubRows.filter((r) => names.includes(r.nome)), error: null }),
        eq: (_c: string, v: string) => ({ limit: () => Promise.resolve({ data: clubRows.filter((r) => r.nome === v), error: null }) }),
      }),
    }),
  },
}));
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: "fan@exemplo.com" }, profile: state.profile, isAuthReady: true, isLoading: false, isAuthenticated: true, hasVoted: true, simActive: state.simActive }),
}));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => null }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => k + (o?.count !== undefined ? `:${o.count}` : "") + (o?.club ? `:${o.club}` : "") }),
}));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/entrar/ClubSearchBox", () => ({
  ResultsList: () => null,
  useClubSearch: () => ({ query: "", setQuery: vi.fn(), results: [], loading: false, open: false, setOpen: vi.fn(), reset: vi.fn() }),
}));
vi.mock("@/lib/sim-fan", () => ({
  getSimClub: () => "Vila Nova",
  getSimSympathies: () => [],
  setSimSympathies: (...a: any[]) => (setSimSympathies as any)(...a),
}));
vi.mock("@/lib/sympathy-vote", async (orig) => ({
  ...(await orig<typeof import("@/lib/sympathy-vote")>()),
  loadSympathies: async () => state.saved,
  saveSympathy: (...a: any[]) => (saveSympathy as any)(...a),
}));

import SimpatiasPosVoto from "./SimpatiasPosVoto";

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname}</div>;
}
const renderPage = () =>
  render(
    <MemoryRouter initialEntries={[{ pathname: "/simpatias", state: { club: { name: "Vila Nova", logo: "x/144.png" } } }]}>
      <Routes>
        <Route path="/simpatias" element={<SimpatiasPosVoto />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
/** nomes das sugestões, na ordem */
const sugestoes = async () => (await screen.findAllByTestId("simpatias-sugestao-nome")).map((n) => n.textContent);
/** toca em "+ Adicionar" na linha do clube e confirma no aviso "Não dá para desfazer" */
const adicionar = async (name: string, confirm = true) => {
  const row = (await screen.findAllByTestId("simpatias-sugestao-row")).find((r) => r.textContent?.includes(name))!;
  fireEvent.click(row.querySelector("[data-testid='simpatias-sugestao']")!);
  await screen.findByTestId("simpatias-confirm");
  fireEvent.click(screen.getByText(confirm ? "sympathy_page.confirm_ok" : "sympathy_page.confirm_cancel"));
};

describe("SimpatiasPosVoto — visual novo", () => {
  beforeEach(() => {
    state.simActive = false;
    state.profile = null;
    state.saved = [];
    state.ranking = [
      { club: "Goias", votes: 9 },
      { club: "Vila Nova", votes: 7 }, // o time do coração NUNCA aparece nos mais escolhidos
      { club: "Corinthians", votes: 5 },
      { club: "Palmeiras", votes: 3 },
      { club: "Vasco DA Gama", votes: 2 },
    ];
    saveSympathy.mockClear();
    setSimSympathies.mockClear();
  });

  it("card 'Voto registrado!' na cor predominante do time (vermelho no Vila Nova, nunca verde) com o apelido; passo 3 de 3; botão laranja", async () => {
    renderPage();
    const banner = await screen.findByTestId("heart-vote-ok");
    expect(banner.textContent).toContain("sympathy_page.registered_title");
    expect(banner.textContent).toContain("Tigrão"); // apelido do time (não o mascote)
    expect(banner.className).not.toContain("hc-success"); // nunca o verde de "deu certo"
    const bannerEl = banner as HTMLElement;
    await waitFor(() => expect(bannerEl.style.backgroundColor).toContain("255, 0, 0")); // Vila Nova: #FF0000 tingido
    expect(bannerEl.style.borderColor.toLowerCase()).toBe("#ff000059"); // #FF0000 com 35% (mesma opacidade da borda verde)
    const checkCircle = bannerEl.querySelector("span") as HTMLElement;
    expect(checkCircle.style.backgroundColor).toBe("rgb(255, 0, 0)"); // círculo do check na cor do time
    const sub = screen.getByText("sympathy_page.registered_sub:Tigrão") as HTMLElement;
    expect(sub.style.color).toBe("rgb(255, 191, 191)"); // subtítulo: tom claro do vermelho do Vila Nova
    expect(screen.getByTestId("step-indicator")).toBeTruthy();
    expect(screen.getByTestId("go-dashboard").className).toContain("bg-hc-orange");
  });

  it("4 vagas livres lado a lado e o aviso 'ainda restam 4 vagas'", async () => {
    renderPage();
    await screen.findByTestId("sympathy-slots");
    expect(screen.getAllByTestId("sympathy-slot-free")).toHaveLength(4);
    expect(screen.getByTestId("simpatias-aviso").textContent).toBe("sympathy_page.warn_many:4");
  });

  it("'Sugestões': os 4 mais escolhidos do censo, sem o time do coração e sem números", async () => {
    renderPage();
    expect(await sugestoes()).toEqual(["Goiás", "Corinthians", "Palmeiras", "Vasco da Gama"]); // nome com acento só na tela (bug #23)
    expect(screen.getByTestId("simpatias-mais-escolhidos").textContent).not.toMatch(/\d/);
  });

  it("se o censo ainda tem poucas simpatias, a lista de reserva completa as 4", async () => {
    state.ranking = [{ club: "Goias", votes: 1 }];
    renderPage();
    const names = await sugestoes();
    expect(names).toHaveLength(4);
    expect(names[0]).toBe("Goiás");
  });

  it("'Adicionar' pede confirmação (a escolha é definitiva): cancelar NÃO grava nada", async () => {
    renderPage();
    await adicionar("Goiás", false);
    await waitFor(() => expect(screen.queryByTestId("simpatias-confirm")).toBeNull());
    expect(saveSympathy).not.toHaveBeenCalled();
    expect(screen.getAllByTestId("sympathy-slot-free")).toHaveLength(4);
  });

  it("confirmou: grava na primeira vaga livre, o aviso muda e o time some das sugestões", async () => {
    renderPage();
    await adicionar("Goiás");
    await waitFor(() => expect(screen.getAllByTestId("sympathy-slot-filled")).toHaveLength(1));
    expect(saveSympathy).toHaveBeenCalledTimes(1);
    expect((saveSympathy.mock.calls[0] as any[])[1].name).toBe("Goias"); // grava o nome do cadastro, igual a antes
    expect(screen.getAllByTestId("sympathy-slot-free")).toHaveLength(3);
    expect(screen.getByTestId("simpatias-aviso").textContent).toBe("sympathy_page.warn_many:3");
    expect(await sugestoes()).not.toContain("Goiás");
  });

  it("com 1 vaga sobrando: 'ainda resta 1 vaga'", async () => {
    state.saved = ["Flamengo", "Palmeiras", "Vasco DA Gama"];
    renderPage();
    await screen.findByTestId("sympathy-slots");
    expect(screen.getByTestId("simpatias-aviso").textContent).toBe("sympathy_page.warn_one");
  });

  it("com as 4 escolhidas: 'Suas 4 simpatias estão escolhidas' e a fileira e a busca somem", async () => {
    state.saved = ["Flamengo", "Goias", "Corinthians", "Palmeiras"];
    renderPage();
    await screen.findByTestId("sympathy-slots");
    expect(screen.getByTestId("simpatias-aviso").textContent).toBe("sympathy_page.all_chosen");
    expect(screen.getAllByTestId("sympathy-slot-filled")).toHaveLength(4);
    expect(screen.queryByTestId("simpatias-mais-escolhidos")).toBeNull();
    expect(screen.queryByPlaceholderText("sympathy_page.search_placeholder")).toBeNull();
  });

  it("'Pular' e 'Ir para o meu painel' levam ao painel, com 0 a 4 simpatias", async () => {
    const a = renderPage();
    fireEvent.click(await screen.findByTestId("simpatias-skip"));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/dashboard"));
    a.unmount();
    renderPage();
    fireEvent.click(await screen.findByTestId("go-dashboard"));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/dashboard"));
  });

  it("teste do Master (simulação): escolhe sem gravar nada no banco", async () => {
    state.simActive = true;
    renderPage();
    await adicionar("Goiás");
    await waitFor(() => expect(setSimSympathies).toHaveBeenCalledWith(["Goias"]));
    expect(saveSympathy).not.toHaveBeenCalled();
  });

  it("tem a busca por qualquer clube do mundo", async () => {
    renderPage();
    expect(await screen.findByPlaceholderText("sympathy_page.search_placeholder")).toBeTruthy();
  });

  it("logo depois do voto: perfil incompleto segue para 'Complete o seu censo' (também no Pular); completo vai ao painel", async () => {
    state.profile = { address_confirmed: false };
    const a = renderPage();
    const go = await screen.findByTestId("go-dashboard");
    expect(go.textContent).toContain("censo.continue");
    fireEvent.click(screen.getByTestId("simpatias-skip"));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/completar-perfil"));
    a.unmount();
    state.profile = { address_confirmed: true, data_nascimento: "1990-01-01", genero: "outros", profissao: "Gari", escolaridade: "medio" };
    renderPage();
    fireEvent.click(await screen.findByTestId("go-dashboard"));
    await waitFor(() => expect(screen.getByTestId("where").textContent).toBe("/dashboard"));
  });
});
