import { describe, expect, it } from "vitest";
import { HEAT_PALETTE, INVADER_PALETTE, getColorByVotes } from "./heat-scale";

// Regra do dono (06/12/2026): sem voto = cor natural do mapa (decidida por quem pinta);
// 1, 2, 10 votos = mais claro; vai escurecendo conforme os votos aumentam.
describe("escala do mapa de calor", () => {
  it("1 voto já pinta no tom mais claro; o máximo de votos fica no tom mais escuro", () => {
    expect(getColorByVotes(1, 100)).toBe(HEAT_PALETTE[0]);
    expect(HEAT_PALETTE.indexOf(getColorByVotes(2, 100))).toBeLessThanOrEqual(1); // 2 votos: ainda tom bem claro
    expect(getColorByVotes(100, 100)).toBe(HEAT_PALETTE[HEAT_PALETTE.length - 1]);
  });

  it("a escala escurece com os votos (claro → escuro, nunca o contrário)", () => {
    const at = (v: number) => HEAT_PALETTE.indexOf(getColorByVotes(v, 100));
    expect(at(1)).toBeLessThan(at(10));
    expect(at(10)).toBeLessThan(at(50));
    expect(at(50)).toBeLessThan(at(100));
    // tons em ordem de luminosidade decrescente (claro primeiro, escuro por último)
    const lum = (hex: string) => {
      const n = parseInt(hex.slice(1), 16);
      return 0.2126 * ((n >> 16) & 255) + 0.7152 * ((n >> 8) & 255) + 0.0722 * (n & 255);
    };
    for (let i = 1; i < HEAT_PALETTE.length; i++) expect(lum(HEAT_PALETTE[i])).toBeLessThan(lum(HEAT_PALETTE[i - 1]));
  });

  it("escala do invasor segue a mesma direção (claro → escuro)", () => {
    expect(getColorByVotes(1, 100, INVADER_PALETTE)).toBe(INVADER_PALETTE[0]);
    expect(getColorByVotes(100, 100, INVADER_PALETTE)).toBe(INVADER_PALETTE[INVADER_PALETTE.length - 1]);
  });
});
