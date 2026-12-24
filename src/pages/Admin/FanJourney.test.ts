import { describe, expect, it } from "vitest";
import { dataBase, matches, missingOf, toCsv, type FanRow } from "./FanJourney";

const base: FanRow = {
  user_id: "1", nome: "Ana", email: "ana@x.com", clube_nome: "CRAC", cidade: "Catalão", votou_em: "2026-12-20T10:00:00Z",
  ultimo_acesso: null, acessos: 0, viu_inicio: true, viu_ranking: false, viu_mapa: false, viu_embaixador: false,
  viu_clube: false, viu_jogos: false, viu_noticias: false, falta_termos: false, falta_endereco: true,
  falta_nascimento: true, falta_genero: true, falta_profissao: false, falta_whatsapp: true, falta_escolaridade: true,
};

describe("Relatório dos torcedores", () => {
  it("filtro 'não abriu' e 'falta dado'", () => {
    expect(matches(base, { kind: "pagina", key: "viu_mapa" })).toBe(true);
    expect(matches(base, { kind: "pagina", key: "viu_inicio" })).toBe(false);
    expect(matches(base, { kind: "dado", key: "falta_endereco" })).toBe(true);
    expect(matches(base, { kind: "dado", key: "falta_profissao" })).toBe(false);
    expect(matches(base, { kind: "todos" })).toBe(true);
  });
  it("planilha com ; acentos e uma linha por torcedor", () => {
    const csv = toCsv([base, { ...base, user_id: "2", nome: 'Zé "do" CRAC' }]);
    expect(csv.startsWith("\uFEFF")).toBe(true);
    const lines = csv.slice(1).split("\r\n");
    expect(lines).toHaveLength(3);
    expect(lines[0]).toContain('"Abriu Mapa de Calor"');
    expect(lines[1]).toContain('"Catalão"');
    expect(lines[2]).toContain('"Zé ""do"" CRAC"');
  });
  it("o que falta para cada um: sem cidade é diferente de cidade por confirmar; WhatsApp sozinho não deixa incompleto", () => {
    expect(missingOf(base)).toEqual(["Confirmar a cidade", "WhatsApp (opcional)", "Nascimento", "Gênero", "Escolaridade"]);
    expect(missingOf({ ...base, cidade: null })[0]).toBe("Cidade");
    expect(matches({ ...base, cidade: null }, { kind: "sem_cidade" })).toBe(true);
    const ok = { ...base, falta_endereco: false, falta_nascimento: false, falta_genero: false, falta_escolaridade: false };
    expect(matches(ok, { kind: "completos" })).toBe(true);
    expect(matches(base, { kind: "incompletos" })).toBe(true);
    expect(toCsv([base])).toContain('"Confirmar a cidade, WhatsApp (opcional), Nascimento, Gênero, Escolaridade"');
  });
  it("base de cada dado: preenchidos de total, sem dividir por zero", () => {
    expect(dataBase([base, { ...base, falta_endereco: false }, base], "falta_endereco")).toEqual({ filled: 1, total: 3, percent: 33 });
    expect(dataBase([], "falta_endereco").percent).toBe(0);
  });
});
