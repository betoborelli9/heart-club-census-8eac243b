/** Regras da correção de rivais: o que muda, o que a IA confirmou e o que fica para o administrador. */
import { describe, expect, it } from "vitest";
import { applyRivalChanges, canonicalRival, sameClub, diffRivals, mergeRivals, parseRivals, readRivalChecks, rivalKey, searchDue, MAX_RIVALS } from "../../supabase/functions/_shared/rivals-review";

const atual = ["Goiás Esporte Clube", "Atlético Clube Goianiense"];

describe("rivais: o que o torcedor pediu", () => {
  it("o mesmo clube escrito de outro jeito não conta como mudança", () => {
    expect(rivalKey("Goiás Esporte Clube")).toBe(rivalKey("GOIAS EC"));
    expect(rivalKey("Goiás")).not.toBe(rivalKey("Goiânia"));
    expect(diffRivals(atual, parseRivals("Goias, Atletico Goianiense"))).toEqual([]);
  });

  it("separa o que incluir do que retirar", () => {
    expect(diffRivals(atual, parseRivals("Goiás Esporte Clube, Goiânia Esporte Clube"))).toEqual([
      { action: "incluir", name: "Goiânia Esporte Clube" },
      { action: "retirar", name: "Atlético Clube Goianiense" },
    ]);
  });

  it("lista sem repetidos e com trava contra abuso", () => {
    expect(parseRivals("Goiás, goias ,  , Vila")).toEqual(["Goiás", "Vila"]);
    expect(parseRivals(Array.from({ length: 50 }, (_, i) => `Time ${i}`).join(","))).toHaveLength(MAX_RIVALS);
  });

  it("aplica inclusões e retiradas na ordem", () => {
    expect(applyRivalChanges(atual, [{ action: "incluir", name: "Goiânia" }, { action: "retirar", name: "goias" }])).toEqual(["Atlético Clube Goianiense", "Goiânia"]);
  });

  it("pesquisa nova só acrescenta: quem já estava continua, sem repetir", () => {
    expect(mergeRivals(["Goiás", "Goiânia"], ["Goias EC", "Atlético-GO"])).toEqual(["Goiás", "Goiânia", "Atlético-GO"]);
    expect(mergeRivals(["Goiás"], [])).toEqual(["Goiás"]);
  });

  it("lista nunca pesquisada ou com mais de 60 dias é pesquisada de novo", () => {
    const agora = Date.parse("2026-12-07T12:00:00Z");
    expect(searchDue(null, agora)).toBe(true);
    expect(searchDue("2026-12-01T12:00:00Z", agora)).toBe(false);
    expect(searchDue("2026-09-01T12:00:00Z", agora)).toBe(true);
  });

  it("nunca troca um clube por outro de nome parecido", () => {
    expect(sameClub("Clube Atlético Mineiro", "Mineiros")).toBe(false);
    expect(sameClub("Ferroviário", "Operario Ferroviario")).toBe(false);
    expect(sameClub("Associação Atlética Portuguesa", "Portuguesa")).toBe(false);
    expect(sameClub("América Futebol Clube (MG)", "America-RN")).toBe(false);
    expect(sameClub("Goiás Esporte Clube", "Goias")).toBe(true);
    expect(sameClub("CR Vasco da Gama", "Vasco DA Gama")).toBe(true);
    expect(sameClub("Real Madrid Club de Fútbol", "Real Madrid")).toBe(true);
  });

  it("nome por extenso vira o nome do cadastro", () => {
    expect(canonicalRival("Clube Atlético Mineiro")).toBe("Atletico-MG");
    expect(canonicalRival("América Futebol Clube (MG)")).toBe("America Mineiro");
    expect(canonicalRival("America Football Club")).toBe("América RJ");
    expect(canonicalRival("Sport Club Corinthians Paulista")).toBe("Corinthians");
    expect(canonicalRival("Athletic Club", "Spain")).toBe("Athletic Bilbao");
    expect(canonicalRival("Athletic Club", "Brazil")).toBe("Athletic Club");
    expect(canonicalRival("Goiânia Esporte Clube")).toBe("Goiânia Esporte Clube");
  });

  it("parecer da IA: o que não vier claro fica sem parecer (vai para o administrador)", () => {
    const pedidos = [
      { action: "incluir" as const, name: "Goiânia Esporte Clube" },
      { action: "incluir" as const, name: "Flamengo" },
      { action: "retirar" as const, name: "Goiás" },
    ];
    const checks = readRivalChecks({ itens: [{ acao: "incluir", nome: "Goiânia", concorda: true, motivo: "Clássico tradicional" }, { acao: "incluir", nome: "Flamengo", concorda: "sim" }] }, pedidos);
    expect(checks).toEqual([{ agrees: true, reasoning: "Clássico tradicional" }, null, null]);
    expect(readRivalChecks(null, pedidos)).toEqual([null, null, null]);
  });
});
