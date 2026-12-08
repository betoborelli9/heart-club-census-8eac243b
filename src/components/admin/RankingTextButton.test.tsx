import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import RankingTextButton from "./RankingTextButton";
import { buildRankingText } from "@/lib/ranking-text";

const rpc = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { rpc: (...a: unknown[]) => rpc(...a) } }));

const clubes = [
  { club: "Goiás", votes: 12 },
  { club: "Vila Nova", votes: 26 },
  { club: "Palmeiras", votes: 1 },
  { club: "Flamengo", votes: 1 },
];

describe("buildRankingText", () => {
  it("lista do 1º ao último, com empate na mesma posição e total", () => {
    const text = buildRankingText(clubes, new Date("2026-12-08T17:30:00Z"));
    expect(text).toContain("Atualizado em 08/12/2026 às 14:30");
    expect(text).toContain(
      ["1º Vila Nova: 26 votos", "2º Goiás: 12 votos", "3º Flamengo: 1 voto (empate)", "3º Palmeiras: 1 voto (empate)"].join("\n"),
    );
    expect(text).toContain("Total: 40 votos em 4 times");
  });

  it("sem votos, diz que não há votos", () => {
    expect(buildRankingText([])).toContain("Ainda não há votos.");
  });
});

describe("RankingTextButton", () => {
  const writeText = vi.fn();
  beforeEach(() => {
    rpc.mockReset();
    writeText.mockReset().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
  });

  it("um clique gera o texto e outro copia", async () => {
    rpc.mockResolvedValue({ data: { clubes, testes_fora: 0 }, error: null });
    render(<RankingTextButton />);
    expect(rpc).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /votos por time/i }));
    const box = (await screen.findByLabelText("Texto com os votos por time")) as HTMLTextAreaElement;
    expect(rpc).toHaveBeenCalledWith("admin_ranking_real");
    expect(box.value).toContain("1º Vila Nova: 26 votos");
    fireEvent.click(screen.getByRole("button", { name: /copiar texto/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(box.value));
    expect(await screen.findByText("Copiado!")).toBeTruthy();
  });

  it("avisa quando há votos de teste fora da lista", async () => {
    rpc.mockResolvedValue({ data: { clubes, testes_fora: 500 }, error: null });
    render(<RankingTextButton />);
    fireEvent.click(screen.getByRole("button", { name: /votos por time/i }));
    expect(await screen.findByText(/500 votos de teste ficaram de fora/)).toBeTruthy();
  });

  it("erro não vira lista vazia", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "x" } });
    render(<RankingTextButton />);
    fireEvent.click(screen.getByRole("button", { name: /votos por time/i }));
    expect(await screen.findByText("Não consegui buscar os votos agora.")).toBeTruthy();
    expect(screen.queryByLabelText("Texto com os votos por time")).toBeNull();
  });
});
