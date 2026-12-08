// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { votesFor } from "./useRivals";

// nomes como estão no Ranking do censo
const ranking = [
  { club: "Vila Nova", votes: 26 },
  { club: "Goias", votes: 12 },
  { club: "Flamengo", votes: 12 },
  { club: "Atletico Goianiense", votes: 11 },
  { club: "Corinthians", votes: 5 },
  { club: "Vasco DA Gama", votes: 5 },
  { club: "Goiânia Esporte Clube", votes: 1 },
  { club: "Barcelona", votes: 2 },
  { club: "ABC", votes: 1 },
  { club: "Sport Recife", votes: 3 },
];

describe("votos do Início = votos do Ranking", () => {
  it("nome por extenso do rival cai no mesmo clube", () => {
    const got = ["Goiás Esporte Clube", "Atlético Clube Goianiense", "Vila Nova FC", "CR Flamengo", "Sport Club Corinthians Paulista", "Club de Regatas Vasco da Gama", "Goiânia Esporte Clube", "Futbol Club Barcelona"].map((n) => votesFor(ranking, n));
    expect(got).toEqual([12, 11, 26, 12, 5, 5, 1, 2]);
  });

  it("clube de nome curto não fica zerado, e nome parecido não soma o voto de outro", () => {
    expect(votesFor(ranking, "ABC")).toBe(1);
    expect(votesFor(ranking, "Santos")).toBe(0);
    // "Sport Club Corinthians" não leva os votos do Sport Recife
    expect(votesFor(ranking, "Sport Club Corinthians Paulista")).toBe(5);
    expect(votesFor(ranking, "Atlético Mineiro")).toBe(0);
    expect(votesFor(ranking, "Espanyol de Barcelona")).toBe(0);
  });
});
