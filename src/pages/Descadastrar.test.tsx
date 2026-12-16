import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const invoke = vi.hoisted(() => vi.fn());
vi.mock("@/integrations/supabase/client", () => ({ supabase: { functions: { invoke } } }));

import Descadastrar from "./Descadastrar";

const abrir = (url: string) => render(<MemoryRouter initialEntries={[url]}><Descadastrar /></MemoryRouter>);

describe("cancelar lembretes", () => {
  beforeEach(() => invoke.mockReset());

  it("abrir a página não cancela nada; só o botão cancela", async () => {
    invoke.mockResolvedValue({ data: { success: true }, error: null });
    abrir("/descadastrar?p=abc");
    expect(invoke).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Não quero mais receber" }));
    await waitFor(() => expect(screen.getByRole("status")).toBeTruthy());
    expect(invoke).toHaveBeenCalledWith("email-unsubscribe", { body: { p: "abc" } });
  });

  it("falha mostra aviso e deixa tentar de novo", async () => {
    invoke.mockResolvedValue({ data: null, error: new Error("x") });
    abrir("/descadastrar?p=abc");
    fireEvent.click(screen.getByRole("button", { name: "Não quero mais receber" }));
    await waitFor(() => expect(screen.getByRole("alert")).toBeTruthy());
    expect(screen.getByRole("button", { name: "Não quero mais receber" })).toBeTruthy();
  });

  it("link sem código não mostra botão", () => {
    abrir("/descadastrar");
    expect(screen.queryByRole("button")).toBeNull();
  });
});
