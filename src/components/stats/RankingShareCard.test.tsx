// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";

vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }),
}));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));

import RankingShareCard, { type RankingShareRow } from "./RankingShareCard";

const r = (club: string, rank: number, mine = false): RankingShareRow => ({ club, rank, tie: false, value: `${50 - rank}%`, bar: 1 / rank, mine });

describe("imagem do ranking (Compartilhar)", () => {
  it("pódio com 1º, 2º e 3º; do 4º em diante em lista; assinatura do site", () => {
    const top = ["Vila Nova", "Flamengo", "Goiás", "Palmeiras", "Atlético-GO"].map((c, i) => r(c, i + 1, i === 0));
    render(<RankingShareCard title="Ranking global" subtitle="Clube do coração" top={top} total={5} />);
    expect(screen.getByTestId("share-podium-1").textContent).toContain("Vila Nova");
    expect(screen.getByTestId("share-podium-2").textContent).toContain("Flamengo");
    expect(screen.getByTestId("share-podium-3").textContent).toContain("Goiás");
    expect(screen.getAllByTestId("share-row").map((e) => e.textContent?.includes("Palmeiras") || e.textContent?.includes("Atlético-GO"))).toEqual([true, true]);
    expect(screen.getByTestId("share-signature").textContent).toContain("votenoseutime.com.br");
  });

  it("clube do torcedor fora do top 10 aparece embaixo, na posição dele, e conta quantos faltam", () => {
    const top = Array.from({ length: 10 }, (_, i) => r(`Clube ${i + 1}`, i + 1));
    render(<RankingShareCard title="Ranking global" subtitle="Clube do coração" top={top} mine={r("Goiatuba EC", 28, true)} total={40} />);
    expect(screen.getByTestId("share-mine").textContent).toContain("28");
    expect(screen.getByTestId("share-mine").textContent).toContain("Goiatuba EC");
    expect(screen.getByText('ranking.new.share_more:{"n":29}')).toBeTruthy();
  });
});
