// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Página Notícias (visual novo): seletor (coração + simpatias), busca, 1 destaque + lista, só título/fonte/link.
const setViewed = vi.fn();
const state = { viewed: "Vila Nova" as string | null };
const userCtx = { user: { id: "u1", email: "x@y.z" }, isAuthenticated: true, isAuthReady: true };
const viewedCtx = (): any => ({ heartClubName: "Vila Nova", viewedClubName: state.viewed, setViewedClubName: setViewed });
let newsData: any[] = [];

vi.mock("@/contexts/UserContext", () => ({ useUser: () => userCtx }));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClub: () => viewedCtx() }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o?.club ? `${k}:${o.club}` : o?.count !== undefined ? `${k}:${o.count}` : k), language: "pt" }),
}));
const palette = { primary: "#C60C30", accent: "#C60C30", stripes: ["#fff", "#fff", "#fff"], strip: ["#C60C30", "#fff", "#C60C30", "#fff"], onPrimary: "#ffffff", hasColors: true };
vi.mock("@/hooks/useTeamPalette", () => ({ useTeamPalette: () => ({ palette, crest: null, nickname: "Tigrão", shortName: "Vila", city: "Goiânia", founded: 1943, loaded: true }) }));
vi.mock("@/hooks/useMySympathies", () => ({ useMySympathies: () => ["Goiás", "Flamengo"] }));
vi.mock("@/components/PageHeader", () => ({ PageHeader: () => <div data-testid="page-header" /> }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => <span /> }));
vi.mock("@/components/entrar/ClubSearchBox", () => ({
  useClubSearch: () => ({ query: "", setQuery: vi.fn(), results: [], loading: false, open: false, setOpen: vi.fn(), reset: vi.fn() }),
  ResultsList: ({ onPick }: any) => <button data-testid="pick-palmeiras" onClick={() => onPick({ name: "Palmeiras", api_id: 121 })} />,
}));
vi.mock("@/integrations/supabase/client", () => {
  const chain: any = {
    select: () => chain,
    in: () => Promise.resolve({ data: [{ nome: "Goiás", escudo_url: null, api_id: 119 }], error: null }),
    ilike: () => chain,
    maybeSingle: () => Promise.resolve({ data: { api_id: 2618, cidade: "Goiânia", pais: "Brazil", nome_curto: "Vila Nova" }, error: null }),
  };
  return { supabase: { from: () => chain, functions: { invoke: () => Promise.resolve({ data: { windowDays: 2, data: newsData }, error: null }) } } };
});

import Noticias from "./Noticias";

const mk = (n: number) => ({ title: `Manchete numero ${n} do Vila Nova hoje cedo`, link: `https://x.test/${n}`, source: `Fonte ${n}`, pubDate: new Date(Date.now() - n * 3600_000).toISOString() });

const renderPage = () => render(<MemoryRouter><Noticias /></MemoryRouter>);

describe("Noticias", () => {
  beforeEach(() => {
    setViewed.mockClear();
    state.viewed = "Vila Nova";
    newsData = [1, 2, 3, 4].map(mk);
  });

  it("mostra o seletor (coração + 2 simpatias) e a busca de qualquer clube do mundo", async () => {
    renderPage();
    expect(await screen.findByTestId("sel-heart")).toBeTruthy();
    await waitFor(() => expect(screen.getAllByTestId("sel-sympathy").length).toBe(2));
    expect(screen.getByTestId("search").getAttribute("placeholder")).toBe("noticias.search");
    // visual novo: sem o cabeçalho antigo (antes o topo aparecia duplicado)
    expect(screen.queryByTestId("page-header")).toBeNull();
  });

  it("1 notícia em destaque e o resto em lista, cada uma abre no site de origem", async () => {
    renderPage();
    const featured = await screen.findByTestId("news-featured");
    expect(featured.getAttribute("href")).toBe("https://x.test/1");
    expect(featured.getAttribute("target")).toBe("_blank");
    const rows = screen.getAllByTestId("news-row");
    expect(rows.length).toBe(3);
    expect(rows[0].textContent).toContain("Fonte 2");
    // nada de foto de terceiros
    expect(featured.querySelector("img")).toBeNull();
    for (const r of rows) expect(r.querySelector("img")).toBeNull();
  });

  it("vindo do Início com ?clube= (simpatia na tela): abre nas notícias DESSE time, não no do coração", async () => {
    render(
      <MemoryRouter initialEntries={["/noticias?clube=Flamengo"]}>
        <Noticias />
      </MemoryRouter>,
    );
    const syms = await screen.findAllByTestId("sel-sympathy");
    const fla = syms.find((b) => b.textContent?.includes("Flamengo"))!;
    expect(fla.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("sel-heart").getAttribute("aria-pressed")).toBe("false");
  });

  it("tocar numa simpatia troca o time mostrado", async () => {
    renderPage();
    const sym = await screen.findAllByTestId("sel-sympathy");
    fireEvent.click(sym[0]);
    expect(setViewed).toHaveBeenCalledWith("Goiás", 119);
  });

  it("buscar outro clube troca o time", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("pick-palmeiras"));
    expect(setViewed).toHaveBeenCalledWith("Palmeiras", 121);
  });

  it("destaque na cor do time mantém as 3 listras (regra do dono) e o título não é gritado", async () => {
    renderPage();
    const featured = await screen.findByTestId("news-featured");
    expect(screen.getByTestId("news-featured-stripes")).toBeTruthy();
    expect(featured.querySelector("h2")!.className).toContain("normal-case");
  });

  it("sem notícias recentes mostra a frase vazia", async () => {
    newsData = [];
    renderPage();
    expect(await screen.findByTestId("news-empty")).toBeTruthy();
  });
});
