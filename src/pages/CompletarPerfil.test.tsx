// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useState } from "react";
import { censusSeen, censusStatus } from "@/lib/profile-completion";

const empty = { address_confirmed: false, data_nascimento: null, genero: null, profissao: null, telefone: null, terms_accepted_at: "x" } as any;
const st = { profile: { ...empty } as any, hasVoted: true, email: "fan@exemplo.com", fail: false, auth: true };
const saved: any[] = [];
let redraw = () => {};
const updateProfile = async (d: any) => {
  if (st.fail) return { error: new Error("rede") }; // o contexto DEVOLVE o erro, não lança
  saved.push(d);
  st.profile = { ...st.profile, ...d };
  redraw();
  return { error: null };
};
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: st.email }, profile: st.profile, hasVoted: st.hasVoted, isAuthReady: true, isLoading: false, isAuthenticated: st.auth, simActive: false, updateProfile, refreshProfile: async () => redraw() }),
}));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => ({ heartClubName: "CRAC" }) }));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ language: "pt", t: (k: string, o?: any) => k + (o?.percent !== undefined ? `:${o.percent}` : "") }) }));
vi.mock("@/components/AddressModal", () => ({
  default: ({ open, onSuccess, noReload }: any) =>
    open ? <button data-testid="modal" data-noreload={String(!!noReload)} onClick={() => { st.profile = { ...st.profile, address_confirmed: true }; onSuccess(); }}>modal</button> : null,
}));

import CompletarPerfil from "./CompletarPerfil";
import CensusInviteCard from "@/components/dashboard/CensusInviteCard";

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
function App({ at }: { at: string }) {
  const [, set] = useState(0);
  redraw = () => set((n) => n + 1);
  return (
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/completar-perfil" element={<CompletarPerfil />} />
        <Route path="/inicio" element={<CensusInviteCard />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}
const open = (at = "/completar-perfil") => render(<App at={at} />);
const state = (s: string) => (screen.queryByTestId(`censo-${s}`) ? "aberto" : "fora");

describe("Complete o seu censo", () => {
  beforeEach(() => {
    Object.assign(st, { profile: { ...empty }, hasVoted: true, email: "fan@exemplo.com", fail: false, auth: true });
    saved.length = 0;
    toast.mockClear();
    localStorage.clear();
  });

  it("conta: voto vale 20%, cada resposta 20%; bairro e WhatsApp não entram", () => {
    expect(censusStatus(null).percent).toBe(20);
    expect(censusStatus({ ...empty, genero: "feminino" }).percent).toBe(40);
    expect(censusStatus({ address_confirmed: true, data_nascimento: "1990-01-01", genero: "feminino", profissao: "Gari" })).toMatchObject({ percent: 100, complete: true, hasPhone: false });
    expect(censusStatus({ ...empty, cidade: "Catalão" } as any).done.territorio).toBe(false); // cidade só detectada não vale
  });

  it("caminho inteiro: território, nascimento+gênero, profissão, WhatsApp; grava cada um na hora", async () => {
    open();
    expect(screen.getByTestId("censo-percent").textContent).toBe("censo.percent:20");
    expect(state("territorio")).toBe("aberto");
    expect(state("whatsapp")).toBe("fora");
    expect(state("nascimento_genero")).toBe("fora"); // uma por vez
    fireEvent.click(screen.getByTestId("censo-salvar-territorio"));
    expect(screen.getByTestId("modal").getAttribute("data-noreload")).toBe("true");
    act(() => screen.getByTestId("modal").click());
    await waitFor(() => expect(state("territorio")).toBe("fora"));

    expect(state("nascimento_genero")).toBe("aberto");
    expect((screen.getByTestId("censo-salvar-nascimento_genero") as HTMLButtonElement).disabled).toBe(true);
    fireEvent.click(screen.getByText("voting.female"));
    fireEvent.change(screen.getByPlaceholderText("censo.year"), { target: { value: "1990" } });
    fireEvent.click(screen.getByTestId("censo-salvar-nascimento_genero"));
    await waitFor(() => expect(state("profissao")).toBe("aberto"));
    expect(saved[0]).toEqual({ data_nascimento: "1990-01-01", genero: "feminino" });

    fireEvent.change(screen.getByPlaceholderText("censo.profissao_placeholder"), { target: { value: "Professor" } });
    fireEvent.click(screen.getByTestId("censo-salvar-profissao"));
    await waitFor(() => expect(screen.getByTestId("censo-percent").textContent).toBe("censo.percent:100"));
    expect(state("whatsapp")).toBe("aberto"); // por último
    fireEvent.change(screen.getByTestId("censo-telefone"), { target: { value: "64999998888" } });
    fireEvent.click(screen.getByTestId("censo-salvar-whatsapp"));
    await waitFor(() => expect(state("whatsapp")).toBe("fora"));
    expect(saved[2]).toEqual({ telefone: "+5564999998888" });
  });

  it("pular tudo não grava nada e nunca prende", () => {
    open();
    for (const s of ["territorio", "nascimento_genero", "profissao", "whatsapp"]) fireEvent.click(screen.getByTestId(`censo-pular-${s}`));
    expect(saved).toHaveLength(0);
    expect(screen.getByTestId("censo-fim")).toBeTruthy();
    expect(screen.getByText("censo.partial_title")).toBeTruthy();
    fireEvent.click(screen.getByTestId("censo-sair"));
    expect(screen.getByTestId("where").textContent).toBe("/dashboard");
  });

  it("mostra só o que falta e não perde a data que já existia", async () => {
    st.profile = { ...empty, address_confirmed: true, profissao: "Gari", telefone: "+55", data_nascimento: "1980-07-15" };
    open();
    expect(screen.queryByTestId("censo-territorio")).toBeNull();
    expect(screen.queryByTestId("censo-whatsapp")).toBeNull();
    fireEvent.click(screen.getByText("voting.male"));
    fireEvent.click(screen.getByTestId("censo-salvar-nascimento_genero"));
    await waitFor(() => expect(saved[0]).toEqual({ data_nascimento: "1980-07-15", genero: "masculino" }));
  });

  it("erro ao gravar avisa e mantém a pergunta aberta", async () => {
    st.profile = { ...empty, address_confirmed: true, data_nascimento: "1980-01-01", genero: "outros" };
    st.fail = true;
    open();
    fireEvent.change(screen.getByPlaceholderText("censo.profissao_placeholder"), { target: { value: "Gari" } });
    fireEvent.click(screen.getByTestId("censo-salvar-profissao"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "censo.error" })));
    expect(state("profissao")).toBe("aberto");
  });

  it("porteiro: sem voto ou sem login vai para /entrar; Master nunca preenche aqui; abrir marca como visto", () => {
    st.hasVoted = false;
    const a = open();
    expect(screen.getByTestId("where").textContent).toBe("/entrar");
    a.unmount();
    Object.assign(st, { hasVoted: true, email: "betoborelli9@gmail.com" });
    const b = open();
    expect(screen.getByTestId("where").textContent).toBe("/dashboard");
    b.unmount();
    localStorage.clear();
    st.email = "fan@exemplo.com";
    expect(censusSeen("u1")).toBe(false);
    open();
    expect(censusSeen("u1")).toBe(true);
  });

  it("convite no Início: aparece até completar e leva para a tela", () => {
    const a = open("/inicio");
    expect(screen.getByTestId("census-invite").textContent).toContain("censo.percent:20");
    fireEvent.click(screen.getByTestId("census-invite"));
    expect(screen.getByTestId("completar-perfil")).toBeTruthy();
    a.unmount();
    st.profile = { address_confirmed: true, data_nascimento: "1990-01-01", genero: "outros", profissao: "Gari" };
    open("/inicio");
    expect(screen.queryByTestId("census-invite")).toBeNull();
  });
});
