// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// Correções no Admin: o que a IA não confirmou espera o veredito do administrador, e a decisão vai para o servidor.
const base = { user_display_name: "Torcedor", old_value: "Goiás", ai_reasoning: "Sem fontes.", status: "pending", created_at: "2026-12-07T12:00:00Z" };
const rows = [
  { ...base, id: "r1", clube_nome: "Vila Nova", field_name: "rivais_incluir", suggested_value: "Goiânia", applied_value: null, ai_verdict: "rejected" },
  { ...base, id: "r2", clube_nome: "Goiás", field_name: "mascote", old_value: "Periquito", suggested_value: "Verdão", applied_value: "Periquito Esmeraldino", ai_verdict: "corrected" },
];
const invoke = vi.fn(async (..._a: any[]) => ({ data: { ok: true, status: "applied" }, error: null as any }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => ({ select: () => ({ order: () => ({ limit: async () => ({ data: rows }) }) }) }),
    functions: { invoke: (...a: any[]) => invoke(...a) },
  },
}));

import AdminCorrectionsTable from "./AdminCorrectionsTable";

afterEach(() => {
  cleanup();
  invoke.mockClear();
});

describe("Admin: correções esperando decisão", () => {
  it("lista o que está pendente; rival só tem aceitar ou recusar, os outros campos também o valor da IA", async () => {
    const onPending = vi.fn();
    render(<AdminCorrectionsTable onPending={onPending} />);
    const rival = await screen.findByTestId("waiting-r1");
    expect(rival.textContent).toContain("Incluir rival: Goiânia");
    expect(within(rival).queryByText("Usar o da IA")).toBeNull();
    expect(within(screen.getByTestId("waiting-r2")).getByText("Usar o da IA")).toBeTruthy();
    expect(onPending).toHaveBeenLastCalledWith(2);
  });

  it("aceitar manda o veredito ao servidor e tira o pedido da fila", async () => {
    render(<AdminCorrectionsTable />);
    fireEvent.click(within(await screen.findByTestId("waiting-r1")).getByText("Aceitar o do torcedor"));
    expect(invoke).toHaveBeenCalledWith("apply-club-correction", { body: { action: "review", id: "r1", decision: "torcedor" } });
    await waitFor(() => expect(screen.queryByTestId("waiting-r1")).toBeNull());
  });

  it("se o servidor falhar, o pedido continua na fila com aviso", async () => {
    invoke.mockImplementationOnce(async () => ({ data: null as any, error: new Error("x") }));
    render(<AdminCorrectionsTable />);
    fireEvent.click(within(await screen.findByTestId("waiting-r2")).getByText("Recusar"));
    await waitFor(() => expect(screen.getByTestId("waiting-r2").textContent).toContain("Não consegui gravar"));
  });
});
