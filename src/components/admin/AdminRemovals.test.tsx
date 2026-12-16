// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const answer: { data: any } = { data: [] };
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: () => Promise.resolve({ data: answer.data, error: null }) } }));

import AdminRemovals, { removalsCsv } from "./AdminRemovals";

const row = {
  id: "1", quando: "2026-12-16T13:00:00Z", acao: "torcedor_apagado", quantidade: 1, quem: "Dono", nome: "=1+1", email: "x@exemplo.com",
  clube: "Vila Nova", cidade: "Goiânia", estado: "GO", mesmo_ip: 2, mesmo_aparelho: 0,
};

describe("Apagados e resetados", () => {
  it("lista quem foi apagado e por quem", async () => {
    answer.data = [row, { ...row, id: "2", acao: "reset_ficticios", quantidade: 40, nome: null, email: null, clube: null, cidade: null, estado: null }];
    render(<AdminRemovals />);
    const lines = await screen.findAllByTestId("removal-row");
    expect(lines).toHaveLength(2);
    expect(lines[0].textContent).toContain("Torcedor apagado");
    expect(lines[0].textContent).toContain("x@exemplo.com");
    expect(lines[0].textContent).toContain("Dono");
    expect(lines[1].textContent).toContain("Votos fictícios resetados (40)");
  });

  it("vazio mostra aviso claro", async () => {
    cleanup();
    answer.data = [];
    render(<AdminRemovals />);
    expect(await screen.findByTestId("removals-empty")).toBeTruthy();
  });

  it("a planilha baixada não deixa nome virar fórmula no Excel", () => {
    const csv = removalsCsv([row]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    expect(csv).toContain('"Torcedor apagado"');
    expect(csv).toContain(`"'=1+1"`);
  });
});
