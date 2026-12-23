import { describe, expect, it } from "vitest";
import { pickCity, pickHood, readAi, similarity } from "../../supabase/functions/_shared/local-check";
import { toUf } from "./uf";

const hood = (name: string, city = "Anápolis", addresstype = "suburb") => ({ name, addresstype, lat: "-16.3", lon: "-48.9", address: { city, state: "Goiás", country: "Brasil" } });

describe("robô que confere bairro digitado", () => {
  it("acha o nome certo mesmo sem acento, sem 'Bairro' ou com erro de digitação", () => {
    const l = [hood("Vila Industrial Jundiaí"), hood("Bairro Jundiaí")];
    expect(pickHood(l, "jundiai", "Anapolis")?.nome).toBe("Bairro Jundiaí");
    expect(pickHood(l, "Jundaí", "Anápolis")?.nome).toBe("Bairro Jundiaí");
    expect(similarity("Jd América", "Jardim America")).toBe(1);
  });
  it("não aceita bairro de outra cidade, rua nem nome diferente", () => {
    expect(pickHood([hood("Bairro Jundiaí", "Goiânia")], "Jundiai", "Anápolis")).toBeNull();
    expect(pickHood([hood("Jundiaí", "Anápolis", "road")], "Jundiai", "Anápolis")).toBeNull();
    expect(pickHood([hood("Setor Central")], "Setor Sul", "Anápolis")).toBeNull();
  });
  it("cidade só vale se o mapa disser que é cidade", () => {
    expect(pickCity([{ ...hood("Bodø"), addresstype: "town" }], "Bodo")).toBeNull(); // ø não é acento: vai para a IA
    expect(pickCity([{ ...hood("Trindade"), addresstype: "town" }], "trindade")?.nome).toBe("Trindade");
  });
  it("resposta da IA precisa de certeza alta e nome parecido", () => {
    expect(readAi('```json\n{"existe":true,"nome_oficial":"Setor Bueno","certeza":"alta"}\n```', "bueno")).toEqual({ existe: true, nome: "Setor Bueno" });
    expect(readAi('{"existe":true,"nome_oficial":"Setor Bueno","certeza":"baixa"}', "bueno")?.existe).toBe(false);
    expect(readAi('{"existe":true,"nome_oficial":"Copacabana","certeza":"alta"}', "bueno")?.existe).toBe(false);
    expect(readAi("não sei", "bueno")).toBeNull();
  });
  it("estado em qualquer formato vira a sigla", () => {
    for (const s of ["Goiás", "goias", "GO", "State of Goiás", "BR-GO"]) expect(toUf(s)).toBe("GO");
    expect(toUf("Lisboa")).toBeNull();
  });
});
