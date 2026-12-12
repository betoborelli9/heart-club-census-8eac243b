// @vitest-environment jsdom
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { user: any; isAuthenticated: boolean; hasVoted: boolean; simActive: boolean } = { user: null, isAuthenticated: false, hasVoted: false, simActive: false };
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: state.user, realUser: state.user, isAuthReady: true, isLoading: false, isAuthenticated: state.isAuthenticated, hasVoted: state.hasVoted, simActive: state.simActive }),
}));
const db = { count: 0 };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: () => ({ select: () => ({ eq: async () => ({ count: db.count, error: null }) }) }) },
}));
vi.mock("@/lib/entry-flow", () => ({ anonymousTarget: () => "/entrar", notVotedTarget: () => "/entrar" }));

import VoteGate from "./VoteGate";

const renderIt = () =>
  render(
    <MemoryRouter initialEntries={["/ranking"]}>
      <Routes>
        <Route path="/ranking" element={<VoteGate><p>PAGINA DO RANKING</p></VoteGate>} />
        <Route path="/entrar" element={<p>TELA DE VOTO</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("VoteGate: páginas do censo só para quem votou", () => {
  beforeEach(() => {
    Object.assign(state, { user: null, isAuthenticated: false, hasVoted: false, simActive: false });
    db.count = 0;
  });

  it("visitante sem login vê o convite e o botão leva para votar", () => {
    renderIt();
    expect(screen.queryByText("PAGINA DO RANKING")).toBeNull();
    expect(screen.getByText("vote_gate.title")).toBeTruthy();
    fireEvent.click(screen.getByTestId("vote-gate-cta"));
    expect(screen.getByText("TELA DE VOTO")).toBeTruthy();
  });

  it("logado sem voto também vê o convite (depois de conferir no banco)", async () => {
    Object.assign(state, { user: { id: "u1", email: "fan@exemplo.com" }, isAuthenticated: true });
    renderIt();
    expect(await screen.findByTestId("vote-gate")).toBeTruthy();
  });

  it("login lento disse 'sem voto', mas o banco tem o voto: mostra a página, nunca o convite", async () => {
    Object.assign(state, { user: { id: "u1", email: "fan@exemplo.com" }, isAuthenticated: true });
    db.count = 1;
    renderIt();
    expect(await screen.findByText("PAGINA DO RANKING")).toBeTruthy();
    expect(screen.queryByTestId("vote-gate")).toBeNull();
  });

  it("quem votou vê a página", () => {
    Object.assign(state, { user: { id: "u1", email: "fan@exemplo.com" }, isAuthenticated: true, hasVoted: true });
    renderIt();
    expect(screen.getByText("PAGINA DO RANKING")).toBeTruthy();
  });

  it("o master sempre entra, mesmo sem voto", () => {
    Object.assign(state, { user: { id: "m1", email: "betoborelli9@gmail.com" }, isAuthenticated: true });
    renderIt();
    expect(screen.getByText("PAGINA DO RANKING")).toBeTruthy();
  });
});
