// Barra de baixo, cabeçalho e rodapé do design novo (mockup aprovado; bugs #5, #6 e #11).
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router-dom";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt" }) }));
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: "fan@exemplo.com" }, realUser: null, profile: { nome_exibicao: "Vinicius Costa" }, isAuthenticated: true, signOut: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn(), rpc: vi.fn(), channel: vi.fn() } }));
vi.mock("@/components/notifications/NotificationBell", () => ({ NotificationBell: () => <button aria-label="notifications.aria" /> }));
vi.mock("@/components/LanguageSwitcher", () => ({ default: () => <button>PT</button> }));

import { act, fireEvent } from "@testing-library/react";
import AppNavBar from "@/components/AppNavBar";
import { stepCompact, type CompactState } from "./useCompactOnScroll";

// Barra de baixo do celular: encolhe ao rolar para baixo e volta ao subir (como Safari/Instagram).
// Nas sequências, a página começa já rolada em 200 px (fora do topo).
const run = (ys: number[], maxY = 3000) =>
  ys.reduce<CompactState[]>((acc, y) => [...acc, stepCompact(acc[acc.length - 1], y, maxY)], [{ compact: false, lastY: 200, acc: 0 }]).slice(1).map((s) => s.compact);

describe("regra de encolher a barra", () => {
  it("no topo da página nunca encolhe", () => {
    expect(run([10, 30, 60, 20])).toEqual([false, false, false, false]);
  });
  it("encolhe depois de rolar um pouco para baixo, não na primeira tremida", () => {
    expect(run([205, 210, 215])).toEqual([false, false, true]);
  });
  it("volta ao subir um pouco", () => {
    expect(run([230, 226, 220])).toEqual([true, true, false]);
  });
  it("tremida para cima e para baixo não fica piscando", () => {
    expect(run([230, 227, 232, 229, 233])).toEqual([true, true, true, true, true]);
  });
  it("perto do fim da página volta inteira (para alcançar o rodapé)", () => {
    expect(run([400, 2990], 3000)).toEqual([true, false]);
  });
  it("o elástico do iPhone (além do fim) não conta como subida", () => {
    expect(run([400, 3050, 3000], 3000)).toEqual([true, false, false]);
  });
});

describe("barra de baixo", () => {
  // rola e espera o próximo quadro (a barra lê a rolagem no máximo 1 vez por quadro)
  const scrollTo = async (y: number) => {
    Object.defineProperty(window, "scrollY", { value: y, configurable: true });
    fireEvent.scroll(window);
    await act(() => new Promise<void>((r) => setTimeout(r, 40)));
  };

  it("encolhe ao rolar para baixo, volta ao subir e ao tocar nela", async () => {
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    render(
      <MemoryRouter initialEntries={["/jogos"]}>
        <AppNavBar />
      </MemoryRouter>,
    );
    const nav = screen.getByTestId("app-navbar");
    expect(nav.getAttribute("data-compact")).toBe("false");
    await scrollTo(300);
    await scrollTo(400);
    expect(nav.getAttribute("data-compact")).toBe("true");
    await scrollTo(380);
    expect(nav.getAttribute("data-compact")).toBe("false");
    await scrollTo(600);
    expect(nav.getAttribute("data-compact")).toBe("true");
    fireEvent.click(nav); // toque na borda da cápsula (fora dos itens)
    expect(nav.getAttribute("data-compact")).toBe("false");
  });

  it("com a barra pequena, UM toque no item já leva para a aba (e a barra volta inteira)", async () => {
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    let path = "";
    const Spy = () => {
      path = useLocation().pathname;
      return null;
    };
    render(
      <MemoryRouter initialEntries={["/jogos"]}>
        <AppNavBar />
        <Spy />
      </MemoryRouter>,
    );
    const nav = screen.getByTestId("app-navbar");
    await scrollTo(300);
    await scrollTo(400);
    expect(nav.getAttribute("data-compact")).toBe("true");
    const ranking = screen.getByRole("link", { name: "navbar.ranking" });
    fireEvent.focus(ranking); // o dedo encostou: não pode mudar o tamanho da barra
    expect(nav.getAttribute("data-compact")).toBe("true");
    fireEvent.click(ranking);
    expect(path).toBe("/stats");
    expect(nav.getAttribute("data-compact")).toBe("false");
  });

  it("tocar no item da tela atual com a barra pequena faz ela crescer", async () => {
    Object.defineProperty(document.documentElement, "scrollHeight", { value: 5000, configurable: true });
    render(
      <MemoryRouter initialEntries={["/jogos"]}>
        <AppNavBar />
      </MemoryRouter>,
    );
    const nav = screen.getByTestId("app-navbar");
    await scrollTo(300);
    await scrollTo(400);
    expect(nav.getAttribute("data-compact")).toBe("true");
    fireEvent.click(screen.getByRole("link", { current: "page" }));
    expect(nav.getAttribute("data-compact")).toBe("false");
  });
});
