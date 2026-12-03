import { describe, expect, it } from "vitest";
import { seasonGuesses, winChances } from "./win-chances";

describe("chance de vitória", () => {
  const forte = { played: 20, goalsFor: 40, goalsAgainst: 12 };
  const fraco = { played: 20, goalsFor: 14, goalsAgainst: 38 };

  it("sempre soma exatamente 100 e não tem negativo", () => {
    for (const [h, a] of [[forte, fraco], [fraco, forte], [forte, forte], [fraco, fraco]] as const) {
      const c = winChances(h, a)!;
      expect(c.home + c.draw + c.away).toBe(100);
      expect(Math.min(c.home, c.draw, c.away)).toBeGreaterThanOrEqual(0);
    }
  });
  it("o time forte em casa é o favorito", () => {
    const c = winChances(forte, fraco)!;
    expect(c.home).toBeGreaterThan(c.away);
    expect(c.home).toBeGreaterThan(c.draw);
  });
  it("times iguais: quem joga em casa leva uma vantagem pequena", () => {
    const c = winChances(forte, forte)!;
    expect(c.home).toBeGreaterThan(c.away);
    expect(c.home - c.away).toBeLessThan(15);
  });
  it("com poucos jogos (ou sem dado) NÃO inventa número", () => {
    expect(winChances({ played: 2, goalsFor: 5, goalsAgainst: 1 }, forte)).toBeNull();
    expect(winChances(forte, { played: 0, goalsFor: 0, goalsAgainst: 0 })).toBeNull();
    expect(winChances(null, forte)).toBeNull();
    expect(winChances(forte, undefined)).toBeNull();
  });
  it("sem nenhum gol dos dois lados não quebra", () => {
    expect(winChances({ played: 5, goalsFor: 0, goalsAgainst: 0 }, { played: 5, goalsFor: 0, goalsAgainst: 0 })).toBeNull();
  });
});

describe("temporada provável do jogo", () => {
  it("jogo de jan–jul: tenta o ano e o anterior (Europa começa no ano passado)", () => {
    expect(seasonGuesses("2027-01-06T19:00:00Z")).toEqual([2027, 2026]);
  });
  it("jogo de ago–dez: o ano do jogo vale para as duas", () => {
    expect(seasonGuesses("2026-10-11T20:30:00Z")).toEqual([2026, 2025]);
  });
});
