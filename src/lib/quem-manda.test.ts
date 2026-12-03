import { describe, expect, it } from "vitest";
import { continentOf, continentRegions, countriesOf, groupRegions, mergeRegions, shareLabel, worldClubs, type DomRow } from "./quem-manda";

// Linhas no formato real da função get_dominant_clubs (dados parecidos com os do censo de hoje).
const rows: DomRow[] = [
  { region: "Brazil", club: "Vila Nova", votes: 22, total: 104 },
  { region: "Brazil", club: "Flamengo", votes: 12, total: 104 },
  { region: "Brazil", club: "Rio Verde", votes: 12, total: 104 },
  { region: "Reino Unido", club: "Goias", votes: 1, total: 2 },
  { region: "Reino Unido", club: "Vila Nova", votes: 1, total: 2 },
  { region: "Espanha", club: "Barcelona", votes: 1, total: 1 },
  { region: "EUA", club: "Barcelona", votes: 1, total: 1 },
  { region: "Noruega", club: "Paysandu", votes: 1, total: 1 },
  { region: "Não informado", club: "Flamengo", votes: 9, total: 9 },
];

describe("quem manda: agrupar por lugar", () => {
  const regions = groupRegions(rows);

  it("acha o time que manda e ordena os lugares pelo total de votos", () => {
    expect(regions[0].region).toBe("Brazil");
    expect(regions[0].leaders).toEqual(["Vila Nova"]);
    expect(regions[0].tie).toBe(false);
    expect(regions[0].clubs.map((c) => c.club)).toEqual(["Vila Nova", "Flamengo", "Rio Verde"]);
  });
  it("a fatia do time usa o TOTAL do lugar (inclui os times que ficaram fora do top)", () => {
    expect(regions[0].total).toBe(104);
    expect(regions[0].clubs[0].share).toBeCloseTo(22 / 104, 5);
  });
  it("empate no topo: os dois times mandam, marcado como empate", () => {
    const uk = regions.find((r) => r.region === "Reino Unido")!;
    expect(uk.tie).toBe(true);
    expect(uk.leaders.sort()).toEqual(["Goias", "Vila Nova"]);
  });
  it("ignora lugar 'Não informado' e linhas sem voto", () => {
    expect(regions.some((r) => /informado/i.test(r.region))).toBe(false);
    expect(groupRegions([{ region: "X", club: "Y", votes: 0, total: 0 }])).toEqual([]);
    expect(groupRegions([])).toEqual([]);
  });
});

describe("quem manda: continentes", () => {
  it("reconhece países em português, inglês e sigla", () => {
    expect(continentOf("Brazil")).toBe("south_america");
    expect(continentOf("Brasil")).toBe("south_america");
    expect(continentOf("BR")).toBe("south_america");
    expect(continentOf("Espanha")).toBe("europe");
    expect(continentOf("Reino Unido")).toBe("europe");
    expect(continentOf("Noruega")).toBe("europe");
    expect(continentOf("EUA")).toBe("north_america");
    expect(continentOf("Japão")).toBe("asia");
    expect(continentOf("Nigéria")).toBe("africa");
    expect(continentOf("Austrália")).toBe("oceania");
  });
  it("país desconhecido não vira continente (nunca chuta)", () => {
    expect(continentOf("Atlântida")).toBeNull();
    expect(continentOf("")).toBeNull();
    expect(continentOf(null)).toBeNull();
  });
  it("soma os países de cada continente e acha quem manda lá", () => {
    const countries = groupRegions(rows);
    const cont = continentRegions(countries);
    const ids = cont.map((c) => c.id);
    expect(ids[0]).toBe("south_america");
    expect(ids).toContain("europe");
    expect(ids).toContain("north_america");
    const eu = cont.find((c) => c.id === "europe")!;
    // Europa: Goiás 1 + Vila Nova 1 (Reino Unido), Barcelona 1 (Espanha), Paysandu 1 (Noruega) → 4 times empatados com 1 voto
    expect(eu.total).toBe(4);
    expect(eu.tie).toBe(true);
    expect(countriesOf("europe", countries).map((c) => c.region).sort()).toEqual(["Espanha", "Noruega", "Reino Unido"]);
  });
  it("ranking mundial soma o time em todos os lugares", () => {
    const w = worldClubs(groupRegions(rows));
    const vn = w.find((c) => c.club === "Vila Nova")!;
    expect(vn.votes).toBe(23);
    expect(w[0].club).toBe("Vila Nova");
    expect(w.find((c) => c.club === "Barcelona")!.votes).toBe(2);
  });
  it("mergeRegions de nada não quebra", () => {
    const m = mergeRegions("x", []);
    expect(m.total).toBe(0);
    expect(m.leaders).toEqual([]);
    expect(m.tie).toBe(false);
  });
});

describe("quem manda: texto da fatia", () => {
  const regions = groupRegions(rows);
  it("lugar grande mostra a porcentagem", () => {
    expect(shareLabel(regions[0])).toBe("21%");
  });
  it("lugar com poucos votos NÃO mostra '100%' (vira bandeira fincada)", () => {
    const es = regions.find((r) => r.region === "Espanha")!;
    expect(shareLabel(es)).toBeNull();
  });
});
