// @vitest-environment jsdom
import { render } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it } from "vitest";
import AdminColorScope, { ADMIN_COLOR_CLASS, isAdminColorPath } from "./AdminColorScope";

const on = () => document.documentElement.classList.contains(ADMIN_COLOR_CLASS);

describe("AdminColorScope", () => {
  afterEach(() => document.documentElement.classList.remove(ADMIN_COLOR_CLASS));

  it("liga as cores de indicativo só nas telas do administrador", () => {
    for (const p of ["/admin", "/admin/votos-ficticios", "/admin-ingestion", "/master/perfil", "/master/votos", "/debug-api"]) expect(isAdminColorPath(p)).toBe(true);
    for (const p of ["/", "/dashboard", "/ranking", "/clube/7", "/jogos", "/mapa-calor", "/entrar", "/administrador", "/masters"]) expect(isAdminColorPath(p)).toBe(false);
  });

  it("põe a classe na página no /admin e tira ao sair", () => {
    const { unmount } = render(<MemoryRouter initialEntries={["/admin"]}><AdminColorScope /></MemoryRouter>);
    expect(on()).toBe(true);
    unmount();
    expect(on()).toBe(false);
  });

  it("não põe a classe nas telas do torcedor", () => {
    render(<MemoryRouter initialEntries={["/dashboard"]}><AdminColorScope /></MemoryRouter>);
    expect(on()).toBe(false);
  });
});
