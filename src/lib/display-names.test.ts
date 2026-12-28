// Regressão dos bugs #22, #23 e #25 (heartclub-design/BUGS-E-MELHORIAS.md): nomes sem acento, "Brazil" e "1 votos".
import { describe, expect, it } from "vitest";
import { clubDisplayName, countryDisplayName, placeDisplay, plural } from "./display-names";

describe("clubDisplayName", () => {
  it("põe acento nos nomes que vêm sem (cadastro/API)", () => {
    expect(clubDisplayName("Goias")).toBe("Goiás");
    expect(clubDisplayName("Sao Paulo")).toBe("São Paulo");
    expect(clubDisplayName("Ceara")).toBe("Ceará");
    expect(clubDisplayName("Atletico Goianiense")).toBe("Atlético-GO");
    expect(clubDisplayName("Gremio")).toBe("Grêmio");
    expect(clubDisplayName("America Mineiro")).toBe("América-MG");
    expect(clubDisplayName("Operario-PR")).toBe("Operário-PR");
    expect(clubDisplayName("Atletico Madrid")).toBe("Atlético de Madrid");
    expect(clubDisplayName("America-RN")).toBe("América-RN");
    expect(clubDisplayName("Nautico Recife")).toBe("Náutico Recife");
  });
  it("'DA/DE/DO' no meio do nome ficam minúsculos", () => {
    expect(clubDisplayName("Vasco DA Gama")).toBe("Vasco da Gama");
    expect(clubDisplayName("Clube DO Remo")).toBe("Clube do Remo");
  });
  it("nome já certo fica igual; vazio vira vazio", () => {
    expect(clubDisplayName("Vila Nova")).toBe("Vila Nova");
    expect(clubDisplayName("Flamengo")).toBe("Flamengo");
    expect(clubDisplayName(null)).toBe("");
  });
});

describe("país e cidade em português", () => {
  it("Brazil → Brasil", () => {
    expect(countryDisplayName("Brazil")).toBe("Brasil");
    expect(countryDisplayName("BRAZIL")).toBe("Brasil");
    expect(countryDisplayName("Spain")).toBe("Espanha");
    expect(countryDisplayName("France")).toBe("França");
    expect(countryDisplayName("Atlantis")).toBe("Atlantis");
  });
  it("cidade do Brasil vira 'Cidade, UF' (como no mockup)", () => {
    expect(placeDisplay("Goiânia, Goiás, Brazil")).toBe("Goiânia, GO");
    expect(placeDisplay("São Paulo, São Paulo, Brazil")).toBe("São Paulo, SP");
    expect(placeDisplay("Rio de Janeiro, Rio de Janeiro, Brazil")).toBe("Rio de Janeiro, RJ");
    expect(placeDisplay("Goiânia, Brazil")).toBe("Goiânia, Brasil");
    expect(placeDisplay("Goiânia, Goiás")).toBe("Goiânia, GO");
  });
  it("fora do Brasil fica como veio", () => {
    expect(placeDisplay("Madrid, Spain")).toBe("Madrid, Spain");
    expect(placeDisplay("")).toBe("");
  });
});

describe("plural", () => {
  it("1 voto / 2 votos / 1.234 votos", () => {
    expect(plural(1, "voto", "votos")).toBe("1 voto");
    expect(plural(2, "voto", "votos")).toBe("2 votos");
    expect(plural(0, "voto", "votos")).toBe("0 votos");
    expect(plural(1234, "voto", "votos")).toBe("1.234 votos");
  });
});
