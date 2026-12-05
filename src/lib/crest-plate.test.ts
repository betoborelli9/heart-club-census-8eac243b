import { describe, expect, it } from "vitest";
import { crestPlateBg, teamPalette } from "@/lib/team-palette";

// Fundo do escudo nos cartões do time: tom escuro da cor do time (estrelas/bordas claras não somem no branco)
describe("crestPlateBg", () => {
  it("vermelho do Vila Nova vira um vermelho escuro (metade do caminho até o fundo do site)", () => {
    expect(crestPlateBg(teamPalette({ cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" }))).toBe("#850606");
  });
  it("time de cor clara (camisa branca) fica no cinza bem claro, não num cinza apagado", () => {
    expect(crestPlateBg(teamPalette({ cor_primaria: "#FFFFFF", cor_secundaria: "#000000" }))).toBe("#E4E4E8");
  });
  it("sem cor no cadastro continua branco, como antes", () => {
    expect(crestPlateBg(teamPalette(null))).toBe("#FFFFFF");
  });
});

import { resultPlace } from "@/components/entrar/ClubSearchBox";
describe("busca de clube: local do resultado", () => {
  it("cidade, estado e país no idioma do site, sem repetir (antes: SÃO PAULO, SÃO PAULO, BRAZIL)", () => {
    expect(resultPlace({ city: "São Paulo", state: "São Paulo", country: "Brazil", location: "" })).toBe("São Paulo, Brasil");
    expect(resultPlace({ city: "São Paulo", state: "Sao Paulo", country: "Brazil", location: "" })).toBe("São Paulo, Brasil");
    expect(resultPlace({ city: "São Paulo, São Paulo", state: "", country: "Brazil", location: "" })).toBe("São Paulo, Brasil");
    expect(resultPlace({ city: "Goiânia", state: "Goiás", country: "Brazil", location: "" })).toBe("Goiânia, Goiás, Brasil");
    expect(resultPlace({ city: "", state: "", country: "", location: "Madrid, Spain" })).toBe("Madrid, Spain");
  });
});
