import { describe, expect, it } from "vitest";
import { buildRankingShareText } from "./ranking-share-text";

const labels = {
  head: "HEART CLUB · Ranking global",
  cta: "Vote no seu time: www.votenoseutime.com.br",
  tie: "empate",
  votes: (n: number) => `${n} ${n === 1 ? "voto" : "votos"}`,
};
const rows = [
  { club: "Vila Nova", votes: 30 },
  { club: "Goiás", votes: 20 },
  { club: "Atlético", votes: 20 },
  { club: "Anápolis", votes: 5 },
];
const pct = (v: number) => `${Math.round((v / 75) * 100)}%`;
const base = { rows, limit: 10, pct, name: (c: string) => c, labels };

describe("buildRankingShareText", () => {
  it("lista do 1º ao último com votos e porcentagem, marca empate e termina com o link", () => {
    const text = buildRankingShareText({ ...base, showNumbers: true });
    expect(text.split("\n")).toEqual([
      "*HEART CLUB · Ranking global*",
      "",
      "1º Vila Nova — 30 votos · 40%",
      "2º Goiás — 20 votos · 27% (empate)",
      "2º Atlético — 20 votos · 27% (empate)",
      "4º Anápolis — 5 votos · 7%",
      "",
      "Vote no seu time: www.votenoseutime.com.br",
    ]);
  });

  it("com os números escondidos, não mostra quantidade de votos, só a porcentagem", () => {
    const text = buildRankingShareText({ ...base, showNumbers: false });
    expect(text).toContain("1º Vila Nova — 40%");
    expect(text).not.toMatch(/votos|voto /);
  });

  it("respeita o limite de times", () => {
    const text = buildRankingShareText({ ...base, limit: 2, showNumbers: true });
    expect(text).toContain("2º Goiás");
    expect(text).not.toContain("Anápolis");
  });
});
