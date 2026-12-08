// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";

vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));

import { LEAGUE_RULES } from "@/data/leagueRules";
import { chanceCards, chanceCell, chanceColumns, chanceValue, competitionName, competitionView, highlightBg, tableZones, zoneKind, type StandingRow, type TableCompetition } from "./table-view";

const rows = (n: number, extra: (i: number) => Partial<StandingRow> = () => ({})): StandingRow[] =>
  Array.from({ length: n }, (_, i) => ({ position: i + 1, teamId: 100 + i, name: `Time ${i + 1}`, points: 60 - i, played: 20, ...extra(i) }));

const comp = (over: Partial<TableCompetition> = {}): TableCompetition => ({
  leagueId: 999,
  leagueName: "Liga",
  leagueType: "League",
  season: 2026,
  standings: rows(10),
  nextMatch: null,
  liveMatch: null,
  ...over,
});

describe("faixas da tabela", () => {
  it("campeonato fora das regras escritas monta as faixas pela descrição da própria tabela", () => {
    const zones = tableZones(
      999,
      10,
      [
        { label: "Promotion - Copa Libertadores (Group Stage: )", positions: [1, 2] },
        { label: "Promotion - Copa Sudamericana (Group Stage: )", positions: [3, 4] },
        { label: "Relegation - Segunda", positions: [9, 10] },
      ],
      "pt",
      "Zona neutra",
    );
    expect(zones.map((z) => [z.kind, z.positions, z.color])).toEqual([
      ["lib", [1, 2], "#FF6B00"],
      ["sul", [3, 4], "#F5F5F5"],
      ["neutral", [5, 6, 7, 8], null],
      ["relegation", [9, 10], "#8E8E95"],
    ]);
    expect(zones[0].name).toBe("Copa Libertadores (fase de grupos)");
    expect(zones[3].name).toBe("Rebaixamento");
  });

  it("sem regra e sem descrição, a tabela fica sem faixas", () => {
    expect(tableZones(999, 10, [], "pt", "Zona neutra")).toEqual([]);
    expect(tableZones(999, 10, undefined, "pt", "Zona neutra")).toEqual([]);
  });

  it("Série A e Série B usam as regras escritas, com as cores do roteiro", () => {
    expect(tableZones(71, 20, null, "pt", "Zona neutra").map((z) => [z.name, z.color])).toEqual([
      ["Libertadores · Fase de grupos", "#FF6B00"],
      ["Pré-Libertadores", "#FFB37A"],
      ["Copa Sul-Americana", "#F5F5F5"],
      ["Zona neutra", null],
      ["Rebaixamento", "#8E8E95"],
    ]);
    expect(tableZones(72, 20, null, "pt", "Zona neutra").map((z) => [z.kind, z.color])).toEqual([
      ["access", "#FF6B00"],
      ["playoff", "#FFB37A"],
      ["neutral", null],
      ["relegation", "#8E8E95"],
    ]);
  });

  it("Sul-Americana, Europa e Conference nunca ficam verdes", () => {
    for (const [id, r] of Object.entries(LEAGUE_RULES)) {
      for (const z of r.zones) expect(z.style.color.toLowerCase()).not.toBe("#10b981");
      for (const z of tableZones(Number(id), 20, null, "pt", "n")) {
        expect(["#10b981", "#22c55e", "#34d399"]).not.toContain(z.color?.toLowerCase());
        if (["sul", "uel", "uecl"].includes(z.kind)) expect(z.color).toBe("#F5F5F5");
      }
    }
  });

  it("reconhece o tipo da faixa pelo texto da API", () => {
    expect(zoneKind("Promotion - Champions League (League phase)")).toBe("ucl");
    expect(zoneKind("Promotion - Champions League (Qualification)")).toBe("uclpre");
    expect(zoneKind("Promotion - Conference League (Qualification)")).toBe("uecl");
    expect(zoneKind("Promotion - Premier League (Promotion Play-offs)")).toBe("playoff");
    expect(zoneKind("Promotion - Goiano (Play Offs: Quarter-finals)")).toBe("playoff");
    expect(zoneKind("Promotion - Serie A")).toBe("access");
    expect(zoneKind("Relegation Play-offs")).toBe("relplayoff");
  });
});

describe("o que mostrar de cada competição", () => {
  const match = (round: string) => ({ id: 1, date: new Date().toISOString(), league: { id: 999, name: "L", round }, home: { id: 100, name: "A", logo: "" }, away: { id: 101, name: "B", logo: "" }, goals: { home: null, away: null } });

  it("copa em mata-mata não tem tabela", () => {
    const v = competitionView(comp({ leagueType: "Cup", nextMatch: match("Quarter-finals") }), 100);
    expect(v.knockout).toBe(true);
    expect(v.rows).toEqual([]);
  });

  it("copa sem tabela é mata-mata em qualquer fase, mesmo sem o tipo informado", () => {
    for (const round of ["1st Round", "5th Round", "Round of 16"]) {
      expect(competitionView(comp({ leagueType: "Cup", standings: [], nextMatch: match(round) }), 100).knockout).toBe(true);
      expect(competitionView(comp({ leagueType: null, standings: [], nextMatch: match(round) }), 100).knockout).toBe(true);
    }
    expect(competitionView(comp({ leagueType: "Cup", standings: [], nextMatch: match("Apertura") }), 100).knockout).toBe(true);
  });

  it("liga ou grupo sem classificação publicada fica 'aguardando', não é mata-mata", () => {
    for (const [leagueType, round] of [["League", "Regular Season - 1"], [null, "Regular Season - 1"], ["Cup", "Group Stage - 1"]] as const) {
      const v = competitionView(comp({ leagueType, standings: [], nextMatch: match(round) }), 100);
      expect([v.knockout, v.pending]).toEqual([false, true]);
    }
    expect(competitionView(comp({ nextMatch: match("Regular Season - 2") }), 100).pending).toBe(false);
  });

  it("campeonato com grupos (ex.: Série D) em fase numerada deixa a tabela antiga de grupos", () => {
    const standings = rows(4, () => ({ group: "Grupo 1" }));
    const v = competitionView(comp({ leagueType: "League", standings, nextMatch: match("2nd Round") }), 100);
    expect([v.knockout, v.rows.length]).toEqual([true, 0]);
  });

  it("fase de grupos mostra só o grupo do clube", () => {
    const standings = [...rows(4, () => ({ group: "Grupo 1" })), ...rows(4, (i) => ({ group: "Grupo 2", teamId: 200 + i }))];
    const v = competitionView(comp({ leagueType: "Cup", standings, nextMatch: match("Group Stage - 2") }), 201);
    expect(v.group).toBe("Grupo 2");
    expect(v.rows.map((r) => r.teamId)).toEqual([200, 201, 202, 203]);
  });

  it("campeonato que não começou fica em ordem alfabética", () => {
    const v = competitionView(comp({ standings: rows(3, (i) => ({ name: ["Zeta", "Alfa", "Meio"][i], points: 0, played: 0 })) }), 100);
    expect(v.notStarted).toBe(true);
    expect(v.rows.map((r) => [r.position, r.name])).toEqual([[1, "Alfa"], [2, "Meio"], [3, "Zeta"]]);
  });

  it("nome: Série B do Brasil ganha acento; a Serie A da Itália não muda", () => {
    expect(competitionName({ leagueName: "Serie B", country: "Brazil" })).toBe("Série B");
    expect(competitionName({ leagueName: "Serie A", country: "Italy" })).toBe("Serie A");
    expect(competitionName({ leagueName: "Goiano - 1", country: "Brazil" })).toBe("Goiano");
  });

  it("destaque do clube é uma cor clara dele, e não some quando o clube é preto", () => {
    expect(highlightBg("#E30613")).toBe("#3e1216");
    expect(highlightBg("#000000")).not.toBe("#151517");
    expect(highlightBg(null)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("colunas de chance", () => {
  const cols = (leagueId: number, total = 20, api: { label: string; positions: number[] }[] = []) => chanceColumns(tableZones(leagueId, total, api, "pt", "n"), total);
  const shape = (c: ReturnType<typeof cols>) => c.map((x) => [x.type, x.family, x.positions[0], x.positions[x.positions.length - 1]]);

  it("Série B: ACESSO · PO+ · CAI", () => {
    expect(shape(cols(72))).toEqual([["up", "access", 1, 2], ["up", "playoff", 1, 6], ["drop", "drop", 17, 20]]);
  });

  it("Série A: TÍTULO · LIB+ (grupos ou pré) · SUL+ · CAI", () => {
    expect(shape(cols(71))).toEqual([["title", "title", 1, 1], ["up", "lib", 1, 6], ["up", "sul", 1, 12], ["drop", "drop", 17, 20]]);
  });

  it("outras ligas: as colunas seguem as faixas da própria tabela", () => {
    expect(shape(cols(39))).toEqual([["title", "title", 1, 1], ["up", "ucl", 1, 4], ["up", "uel", 1, 5], ["up", "uecl", 1, 6], ["drop", "drop", 18, 20]]);
    expect(shape(cols(999, 12, [{ label: "Promotion - Goiano (Play Offs: Quarter-finals)", positions: [1, 2, 3, 4, 5, 6, 7, 8] }, { label: "Relegation - Goiano 2", positions: [11, 12] }]))).toEqual([
      ["up", "playoff", 1, 8],
      ["drop", "drop", 11, 12],
    ]);
    expect(cols(999, 12)).toEqual([]);
  });

  it("cada coluna soma as de cima; quem está no play-off leva a chance real na coluna ACESSO", () => {
    const [access, po, drop] = cols(72);
    const dist = [0.01, 0.02, 0.4, 0.2, 0.1, 0.06, 0.21, ...Array(13).fill(0)];
    expect(chanceValue(access, dist)).toBeCloseTo(0.03);
    expect(chanceValue(po, dist)).toBeCloseTo(0.79);
    expect(chanceValue(drop, dist)).toBe(0);
    expect(chanceValue(access, dist, 0.61)).toBe(0.61);
    expect(chanceValue(po, dist, 0.61)).toBeCloseTo(0.79);
  });

  it("formato das células", () => {
    expect([0, 0.004, 0.0099, 0.01, 0.5, 0.994, 0.995, 1].map(chanceCell)).toEqual(["–", "–", "–", "1%", "50%", "99%", ">99%", ">99%"]);
  });

  it("três cartões: o do meio acompanha a posição do clube", () => {
    const a = cols(71);
    expect(chanceCards(a, 3).map((c) => c.family)).toEqual(["title", "lib", "drop"]);
    expect(chanceCards(a, 10).map((c) => c.family)).toEqual(["title", "sul", "drop"]);
    expect(chanceCards(a, 19).map((c) => c.family)).toEqual(["title", "sul", "drop"]);
    expect(chanceCards(cols(72), 3).map((c) => c.family)).toEqual(["access", "playoff", "drop"]);
  });
});
