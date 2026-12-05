// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

// Gerenciar meus dados (visual novo): mesmos e-mails para o DPO e o mesmo pedido de ocultação, sempre com "Tem certeza?" antes.
const h = vi.hoisted(() => ({
  rpc: vi.fn((..._a: any[]) => Promise.resolve({ data: { message: "ok" }, error: null })),
  update: vi.fn((..._a: any[]) => Promise.resolve({ error: null as unknown })),
  toast: vi.fn(),
  profile: {} as any,
  auth: true,
}));

vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: "fan@x.com" }, profile: h.profile, isAuthenticated: h.auth, isAuthReady: true, updateProfile: h.update }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: h.toast }) }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: h.rpc } }));

import PrivacyManagement from "./PrivacyManagement";

const renderPage = () => render(<MemoryRouter><PrivacyManagement /></MemoryRouter>);

describe("Gerenciar meus dados", () => {
  beforeEach(() => {
    h.rpc.mockClear();
    h.update.mockClear();
    h.toast.mockClear();
    h.profile = {};
    h.auth = true;
  });

  it("sem login: vai para a tela de login (antes ficava a página vazia)", () => {
    h.auth = false;
    render(
      <MemoryRouter initialEntries={["/gerenciar-dados"]}>
        <Routes>
          <Route path="/gerenciar-dados" element={<PrivacyManagement />} />
          <Route path="/login" element={<p>tela de login</p>} />
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("tela de login")).toBeTruthy();
  });

  it("mostra a conta e os 2 pedidos por e-mail ao DPO (iguais a antes)", () => {
    renderPage();
    expect(screen.getByText("fan@x.com")).toBeTruthy();
    expect(screen.getByTestId("privacy-copy").getAttribute("href")).toBe(
      "mailto:admin@heartclubapp.com?subject=Solicita%C3%A7%C3%A3o%20LGPD%20-%20Acesso%20aos%20meus%20dados&body=Conta:%20fan%40x.com",
    );
    expect(screen.getByTestId("privacy-dpo").getAttribute("href")).toContain("D%C3%BAvidas");
  });

  it("pedir a ocultação pergunta antes; só grava depois do sim", async () => {
    renderPage();
    fireEvent.click(screen.getByTestId("privacy-request"));
    expect(await screen.findByText("Tem certeza?")).toBeTruthy();
    expect(h.rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByText("Sim, ocultar meus dados"));
    await waitFor(() => expect(h.rpc).toHaveBeenCalledWith("request_account_deletion"));
  });

  it("já pediu: mostra a data e não oferece pedir de novo", () => {
    h.profile = { deletion_requested_at: "2026-11-20T12:00:00Z" };
    renderPage();
    expect(screen.getByTestId("privacy-requested").textContent).toContain("20/11/2026");
    expect(screen.queryByTestId("privacy-request")).toBeNull();
  });

  it("Seu nome: vem preenchido, salva o nome novo (limpo) e avisa", async () => {
    h.profile = { nome_exibicao: "viniciusmb7901" };
    renderPage();
    const input = screen.getByTestId("display-name-input") as HTMLInputElement;
    expect(input.value).toBe("viniciusmb7901");
    expect((screen.getByTestId("display-name-save") as HTMLButtonElement).disabled).toBe(true); // nada mudou
    fireEvent.change(input, { target: { value: "  Vinicius   Borelli " } });
    fireEvent.click(screen.getByTestId("display-name-save"));
    await waitFor(() => expect(h.update).toHaveBeenCalledWith({ nome_exibicao: "Vinicius Borelli" }));
    await waitFor(() => expect(h.toast).toHaveBeenCalledWith(expect.objectContaining({ title: "Nome atualizado" })));
  });

  it("Seu nome: e-mail ou palavrão não grava e mostra o motivo", async () => {
    h.profile = { nome_exibicao: "Fan" };
    renderPage();
    const input = screen.getByTestId("display-name-input");
    fireEvent.change(input, { target: { value: "fan@x.com" } });
    fireEvent.click(screen.getByTestId("display-name-save"));
    expect((await screen.findByTestId("display-name-error")).textContent).toContain("e-mail");
    fireEvent.change(input, { target: { value: "Porra" } });
    fireEvent.click(screen.getByTestId("display-name-save"));
    expect((await screen.findByTestId("display-name-error")).textContent).toContain("não é permitido");
    expect(h.update).not.toHaveBeenCalled();
  });

  it("Seu nome: se o banco falhar, avisa e não mostra sucesso", async () => {
    h.profile = { nome_exibicao: "Fan" };
    h.update.mockResolvedValueOnce({ error: new Error("rls") });
    renderPage();
    fireEvent.change(screen.getByTestId("display-name-input"), { target: { value: "Fan Novo" } });
    fireEvent.click(screen.getByTestId("display-name-save"));
    expect((await screen.findByTestId("display-name-error")).textContent).toContain("Não foi possível salvar");
    expect(h.toast).not.toHaveBeenCalled();
  });
});
