// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { hojeBrasilia, textoParaMuse, ultimosDias, type FunilDia } from "@/lib/funil-texto";
import { AdminAccessContext } from "@/contexts/AdminAccess";

const row = (dia: string, abriram: number, insta: number, votaram: number): FunilDia => ({
  dia, abriram, abriram_instagram: insta, tocaram_time: 0, tocaram_google: 0, votaram,
});
const state = vi.hoisted(() => ({ rows: [] as unknown[] }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: () => Promise.resolve({ data: state.rows, error: null }) },
}));
import MasterEntryFunnel from "./MasterEntryFunnel";

const HOJE = "2026-12-30";
const ROWS = [row(HOJE, 900, 900, 900), row("2026-12-20", 157, 75, 50), row("2026-12-18", 467, 412, 24), row("2026-12-10", 2, 0, 2)];

describe("texto para o Muse", () => {
  const texto = textoParaMuse(ROWS, HOJE);
  it("põe os melhores dias em ordem e deixa hoje (dia incompleto) fora da disputa", () => {
    expect(texto).toContain("DIAS COM MAIS VOTOS\n1. 20/12 (dom): 50 votos");
    expect(texto).toContain("DIAS COM MAIS GENTE DO INSTAGRAM\n1. 18/12 (sex): 412 pelo Instagram");
    expect(texto).toContain("30/12 (qua) até agora: 900 entraram");
  });
  it("dia com pouca gente não vira o melhor aproveitamento", () => {
    expect(texto).toContain("ou mais)\n1. 20/12 (dom): 32% (50 de 157)");
    expect(texto).not.toContain("100% (2 de 2)\n2.");
  });
  it("conta 14 dias de calendário e aguenta lista vazia", () => {
    expect(ultimosDias([row("2026-12-17", 1, 0, 0), row("2026-12-16", 1, 0, 0)], 14, HOJE).map((r) => r.dia)).toEqual(["2026-12-17"]);
    expect(textoParaMuse([], HOJE)).toContain("Sem dados ainda.");
  });
  it("usa o dia de Brasília, não o de Londres", () => {
    expect(hojeBrasilia(new Date("2026-12-31T01:00:00Z"))).toBe(HOJE);
  });
});

describe("botão Enviar ao Muse", () => {
  const writeText = vi.fn();
  beforeEach(() => {
    state.rows = [row(hojeBrasilia(), 8, 3, 3)];
    writeText.mockReset().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  });
  afterEach(cleanup);

  it("copia o texto e avisa", async () => {
    render(<MasterEntryFunnel />);
    fireEvent.click(await screen.findByTestId("enviar-muse"));
    await waitFor(() => expect(screen.getByTestId("enviar-muse").textContent).toContain("Copiado"));
    expect(writeText.mock.calls[0][0]).toContain("8 entraram (3 pelo Instagram)");
  });
  it("quem só pode ver não tem o botão", async () => {
    render(<AdminAccessContext.Provider value={false}><MasterEntryFunnel /></AdminAccessContext.Provider>);
    await screen.findByTestId("master-entry-funnel");
    expect(screen.queryByTestId("enviar-muse")).toBeNull();
  });
});
