import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const { rpc, user, pdf } = vi.hoisted(() => ({ rpc: vi.fn(), user: { current: {} as any }, pdf: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc } }));
vi.mock("@/contexts/UserContext", () => ({ useUser: () => user.current }));
vi.mock("@/lib/pdf-export", () => ({ exportBrandedPdf: pdf }));

import PageAudience, { daily, pdfSections, returnRate, trend, type Audience } from "./PageAudience";

const n = (d30: number, o = {}) => ({ hoje: 1, d7: 20, d7_antes: 40, d30, voltaram: 5, media_dia: 1.5, ...o });
const data: Audience = {
  gerado_em: "2026-12-24T22:00:00Z", hoje: "2026-12-24",
  paginas: [{ k: "entrada", ...n(2861) }, { k: "total", ...n(480) }, { k: "inicio", ...n(391) }, { k: "ranking", ...n(115) }, { k: "noticias", ...n(7) }],
  dias: [{ k: "inicio", dia: "2026-12-23", n: 14 }, { k: "inicio", dia: "2026-12-24", n: 4 }],
  clubes: [{ id: "142", nome: "Vila Nova", ...n(21) }, { id: "151", nome: "Goias", ...n(4) }],
};
const show = () => render(<MemoryRouter><PageAudience /></MemoryRouter>);

beforeEach(() => {
  vi.clearAllMocks();
  user.current = { user: { email: "gestor@x.com" }, profile: { role: "gestor" }, isLoading: false };
  rpc.mockResolvedValue({ data, error: null });
});

describe("Audiência por página", () => {
  it("torcedor comum não entra e nada é pedido ao banco", () => {
    user.current = { user: { email: "a@x.com" }, profile: { role: "user" }, isLoading: false };
    show();
    expect(screen.getByTestId("audience-denied")).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });

  it("mostra páginas, clubes com base e separa os pequenos e a porta de entrada", async () => {
    show();
    await waitFor(() => expect(screen.getByTestId("audience-pages").textContent).toContain("Início do torcedor"));
    expect(screen.getByTestId("audience-pages").textContent).not.toContain("Porta de entrada");
    expect(screen.getByTestId("audience-clubs").textContent).toContain("Vila Nova");
    expect(screen.getByTestId("audience-small-clubs").textContent).toContain("Goiás 4");
    expect(screen.getByTestId("audience-entry").textContent).toContain("2.861");
    fireEvent.click(screen.getByText("Ranking"));
    expect(screen.getByTestId("audience-chart").textContent).toContain("Ranking: pessoas por dia");
  });

  it("falha do banco aparece como falha, nunca como zero", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "caiu" } });
    show();
    await waitFor(() => expect(screen.getByTestId("audience-error").textContent).toContain("caiu"));
  });

  it("PDF do parceiro: sem porta de entrada, sem base pequena", async () => {
    show();
    await waitFor(() => expect((screen.getByTestId("audience-pdf") as HTMLButtonElement).disabled).toBe(false));
    fireEvent.click(screen.getByTestId("audience-pdf"));
    expect(pdf).toHaveBeenCalledOnce();
    const all = JSON.stringify(pdfSections(data));
    expect(all).toContain("Início do torcedor");
    expect(all).toContain("Vila Nova");
    for (const no of ["Porta de entrada", "2.861", "Goiás", "Notícias"]) expect(all).not.toContain(no);
  });

  it("contas: dia vazio vira zero, hoje fica fora do gráfico, tendência só com base", () => {
    const d = daily(data, "inicio");
    expect(d).toHaveLength(30);
    expect(d[29]).toEqual({ dia: "2026-12-23", n: 14 });
    expect(d[0]).toEqual({ dia: "2026-11-24", n: 0 });
    expect(trend(n(1))).toBe("caiu 50%");
    expect(trend(n(1, { d7: 40 }))).toBe("estável");
    expect(trend(n(1, { d7_antes: 3 }))).toContain("sem base");
    expect(returnRate(n(0))).toBe(0);
  });
});
