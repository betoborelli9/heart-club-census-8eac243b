// Barra de baixo, cabeçalho e rodapé do design novo (mockup aprovado; bugs #5, #6 e #11).
import { describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt" }) }));
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: "fan@exemplo.com" }, realUser: null, profile: { nome_exibicao: "Vinicius Costa" }, isAuthenticated: true, signOut: vi.fn() }),
}));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke: vi.fn() }, from: vi.fn(), rpc: vi.fn(), channel: vi.fn() } }));
vi.mock("@/components/notifications/NotificationBell", () => ({ NotificationBell: () => <button aria-label="notifications.aria" /> }));
vi.mock("@/components/LanguageSwitcher", () => ({ default: () => <button>PT</button> }));

import AppNavBar from "@/components/AppNavBar";
import { AppHeader } from "./AppHeader";
import { initialsOf } from "./AvatarMenu";
import GlobalFooter from "@/components/GlobalFooter";

const at = (path: string, ui: JSX.Element) => render(<MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter>);

describe("barra de baixo do celular", () => {
  it("5 itens; o ativo é a pílula laranja com nome, os outros só ícone com nome acessível", () => {
    at("/jogos", <AppNavBar />);
    const nav = screen.getByTestId("app-navbar");
    const links = within(nav).getAllByRole("link");
    expect(links).toHaveLength(5);
    const active = links.find((l) => l.getAttribute("aria-current") === "page")!;
    expect(active.textContent).toBe("navbar.games");
    expect(active.className).toContain("bg-hc-orange");
    const others = links.filter((l) => l !== active);
    for (const l of others) {
      expect(l.textContent).toBe("");
      expect(l.getAttribute("aria-label")).toBeTruthy();
    }
  });
  it("Página do clube conta como Jogos (mockup); só aparece no celular", () => {
    at("/clube/1?liga=71&temp=2026", <AppNavBar />);
    expect(screen.getAllByRole("link").find((l) => l.getAttribute("aria-current") === "page")!.textContent).toBe("navbar.games");
    expect(screen.getByTestId("app-navbar").parentElement!.className).toContain("lg:hidden");
  });
});

describe("cabeçalho do computador", () => {
  it("logo original, links com o ativo em laranja, busca de clube, sino e avatar", () => {
    at("/stats", <AppHeader />);
    const header = screen.getByTestId("app-header");
    expect(header.className).toContain("lg:block");
    expect((within(header).getByAltText("Heart Club") as HTMLImageElement).src).toContain("logo-384");
    expect(within(header).getAllByRole("link").find((l) => l.getAttribute("aria-current") === "page")!.textContent).toBe("navbar.ranking");
    expect(screen.getByTestId("header-search").getAttribute("placeholder")).toBe("hc_shell.search_club");
    expect(screen.getByLabelText("notifications.aria")).toBeTruthy();
    expect(screen.getByTestId("avatar-menu").textContent).toBe("VC");
  });
  it("iniciais do avatar", () => {
    expect(initialsOf("Vinicius Costa")).toBe("VC");
    expect(initialsOf("Beto")).toBe("BE");
    expect(initialsOf(null, "fan@x.com")).toBe("F");
  });
});

describe("rodapé", () => {
  it("links do mockup + 'Enviar sugestão'; espaço livre no fim para não ficar atrás da barra (bug #5)", () => {
    at("/dashboard", <GlobalFooter />);
    const f = screen.getByTestId("global-footer");
    expect(f.className).toContain("pb-[150px]");
    expect(screen.getByTestId("footer-feedback").textContent).toBe("hc_shell.menu_feedback");
    expect(screen.getByText("hc_shell.footer_privacy")).toBeTruthy();
  });
  it("some nas telas de fluxo", () => {
    at("/simpatias", <GlobalFooter />);
    expect(screen.queryByTestId("global-footer")).toBeNull();
  });
});
