// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Corrigir dados (tela 10): campos já preenchidos, alterado destacado com o valor antigo, botão conta as alterações e só o
// que mudou vai para a edge function (que é quem aplica e registra — a regra não mudou).
const cacheRow = {
  id: 1, nome: "Vila Nova", escudo_url: null, cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF", cor_terciaria: null, cor_quarta: null,
  mascote: "Tigrão", fundado: 1943, cidade: "Goiânia, Goiás", pais: "Brazil", estadio_nome: "Estádio OBA", estadio_cidade: "Goiânia",
  estadio_capacidade: 11788, tem_feminino: true, nome_curto: "VIL", division: "Goiano - 1", rivais: ["Goiás"],
};
const invoke = vi.fn(async () => ({ data: { results: [] }, error: null }));
const chain = (data: any) => {
  const c: any = { select: () => c, eq: () => c, ilike: () => c, maybeSingle: async () => ({ data }) };
  return c;
};
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => chain(t === "votos" ? { clube_nome: "Vila Nova" } : cacheRow),
    functions: { invoke: (...a: any[]) => (invoke as any)(...a) },
  },
}));
const userCtx = { user: { id: "u1" }, isLoading: false };
vi.mock("@/contexts/UserContext", () => ({ useUser: () => userCtx }));
const toastObj = { toast: () => {} };
vi.mock("@/hooks/use-toast", () => ({ useToast: () => toastObj }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }),
}));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/correcao/RivalsCombobox", () => ({
  default: ({ value, onChange }: any) => (
    <div>
      {value.join("|")}
      <button onClick={() => onChange([...value, "Atlético-GO"])} data-testid="mock-add-rival">add</button>
    </div>
  ),
}));

import Correcao, { fieldChanged } from "./Correcao";

const renderPage = () => render(<MemoryRouter><Correcao /></MemoryRouter>);

describe("Corrigir dados (tela 10)", () => {
  beforeEach(() => invoke.mockClear());

  it("campos já vêm com o valor atual; país em português sem contar como alteração", async () => {
    renderPage();
    expect(((await screen.findByTestId("field-mascote")) as HTMLInputElement).value).toBe("Tigrão");
    expect((screen.getByTestId("field-pais") as HTMLInputElement).value).toBe("Brasil");
    expect(screen.getByTestId("correcao-send").textContent).toContain("correction.send_zero");
    expect((screen.getByTestId("correcao-send") as HTMLButtonElement).disabled).toBe(true);
  });

  it("alterado fica destacado com o valor antigo e o botão conta", async () => {
    renderPage();
    const cap = (await screen.findByTestId("field-estadio_capacidade")) as HTMLInputElement;
    fireEvent.change(cap, { target: { value: "12.000" } });
    expect(screen.getByTestId("changed-estadio_capacidade").textContent).toContain('"old":"11.788"');
    expect(screen.getByTestId("correcao-send").textContent).toContain('correction.send_n:{"count":1}');
    fireEvent.click(screen.getByTestId("mock-add-rival"));
    expect(screen.getByTestId("correcao-send").textContent).toContain('"count":2');
  });

  it("Cancelar desfaz as alterações", async () => {
    renderPage();
    const m = (await screen.findByTestId("field-mascote")) as HTMLInputElement;
    fireEvent.change(m, { target: { value: "Colorado" } });
    fireEvent.click(screen.getByTestId("correcao-cancel"));
    expect((screen.getByTestId("field-mascote") as HTMLInputElement).value).toBe("Tigrão");
    expect(screen.getByTestId("correcao-send").textContent).toContain("correction.send_zero");
  });

  it("envia só o que mudou, para a mesma edge function de antes", async () => {
    renderPage();
    fireEvent.change(await screen.findByTestId("field-estadio_capacidade"), { target: { value: "12.000" } });
    fireEvent.click(screen.getByTestId("mock-add-rival"));
    fireEvent.click(screen.getByTestId("correcao-send"));
    await waitFor(() => expect(invoke).toHaveBeenCalledTimes(1));
    const [fn, opts] = (invoke.mock.calls[0] as any[]);
    expect(fn).toBe("apply-club-correction");
    expect(opts.body.corrections).toEqual([
      { field: "estadio_capacidade", value: "12000" },
      { field: "rivais", value: "Goiás, Atlético-GO" },
    ]);
  });

  it("resultado: só o conferido aparece aplicado; o não conferido aparece rejeitado (riscado, sem aplicar)", async () => {
    invoke.mockImplementationOnce(async () => ({
      data: {
        results: [
          { field: "estadio_capacidade", suggested: "12000", applied: 12000, verdict: "confirmed", reasoning: "Fontes confirmam.", status: "applied" },
          { field: "mascote", suggested: "Colorado", applied: null, verdict: "rejected", reasoning: "As fontes dizem Tigrão.", status: "rejected" },
        ],
      },
      error: null,
    }));
    renderPage();
    fireEvent.change(await screen.findByTestId("field-mascote"), { target: { value: "Colorado" } });
    fireEvent.change(screen.getByTestId("field-estadio_capacidade"), { target: { value: "12.000" } });
    fireEvent.click(screen.getByTestId("correcao-send"));
    const box = await screen.findByTestId("correcao-results");
    expect(box.textContent).toContain("correction.analyzed_title");
    expect(box.textContent).toContain("correction.partial_note");
    expect(box.textContent).toContain("correction.rejected");
    expect(box.textContent).toContain("12000");
  });

  it("o que a IA não confirmou aparece como 'a equipe vai decidir', sem riscar", async () => {
    invoke.mockImplementationOnce(async () => ({
      data: {
        results: [
          { field: "rivais_incluir", suggested: "Atlético-GO", applied: null, verdict: "rejected", reasoning: "Não achei rivalidade.", status: "pending" },
        ],
      },
      error: null,
    }));
    renderPage();
    await screen.findByTestId("field-mascote");
    fireEvent.click(screen.getByTestId("mock-add-rival"));
    fireEvent.click(screen.getByTestId("correcao-send"));
    const box = await screen.findByTestId("correcao-results");
    expect(box.textContent).toContain("correction.field_add_rival: Atlético-GO — correction.pending");
    expect(box.textContent).toContain("correction.review_note");
    expect(box.querySelector(".line-through")).toBeNull();
  });

  it("comparação como o servidor: maiúsculas/espaços e números só pelos dígitos; vazio não conta", () => {
    expect(fieldChanged("mascote", " tigrão ", "Tigrão")).toBe(false);
    expect(fieldChanged("estadio_capacidade", "11.788", "11788")).toBe(false);
    expect(fieldChanged("mascote", "", "Tigrão")).toBe(false);
    expect(fieldChanged("mascote", "Colorado", "Tigrão")).toBe(true);
  });
});
