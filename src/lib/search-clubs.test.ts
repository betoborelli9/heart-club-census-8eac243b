import { beforeEach, describe, expect, it, vi } from "vitest";

const state: { cacheRows: any[]; serverRows: any[]; originals?: any[] } = { cacheRows: [], serverRows: [] };

vi.mock("@/integrations/supabase/client", () => {
  const chain: any = {
    select: () => chain,
    or: () => chain,
    in: () => ({ limit: () => Promise.resolve({ data: state.originals ?? [], error: null }) }),
    limit: () => Promise.resolve({ data: state.cacheRows, error: null }),
  };
  return {
    supabase: {
      from: () => chain,
      functions: { invoke: () => Promise.resolve({ data: state.serverRows, error: null }) },
    },
  };
});

import { searchClubsWithFallback } from "./search-clubs";

const psgServer = {
  api_id: 85,
  name: "Paris Saint Germain",
  city: "Paris",
  country: "France",
  logo: "x.png",
  source: "cache",
};

describe("busca de clubes por sigla e apelido", () => {
  beforeEach(() => {
    state.cacheRows = [];
    state.serverRows = [];
  });

  it("PSG encontra o Paris Saint Germain (resposta confirmada pelo servidor)", async () => {
    state.serverRows = [psgServer];
    const r = await searchClubsWithFallback("PSG");
    expect(r.map((c) => c.name)).toContain("Paris Saint Germain");
  });

  it("PSG também funciona pela base local (nome curto)", async () => {
    state.cacheRows = [{ id: 3, nome: "Paris Saint Germain", nome_curto: "PSG", cidade: "Paris", pais: "France", escudo_url: "x.png", api_id: "85", aliases: [] }];
    const r = await searchClubsWithFallback("psg");
    expect(r.map((c) => c.name)).toContain("Paris Saint Germain");
  });

  it("apelido guardado (alias) também encontra o clube", async () => {
    state.cacheRows = [{ id: 9, nome: "Agro EC", nome_curto: "Agro", cidade: "Catalão", pais: "Brazil", escudo_url: "y.png", api_id: "1", aliases: ["Abecat"] }];
    const r = await searchClubsWithFallback("abecat");
    expect(r.map((c) => c.name)).toContain("Agro EC");
  });

  it("resultado da API que não tem nada a ver com o que foi digitado continua sendo descartado", async () => {
    state.serverRows = [{ api_id: 1, name: "Clube Qualquer", city: "X", country: "Y", logo: "", source: "api" }];
    const r = await searchClubsWithFallback("zzzzz");
    expect(r).toEqual([]);
  });

  it("ficha repetida some da busca e a certa entra no lugar, uma vez só", async () => {
    const certa = { id: 654, nome: "América RJ", nome_curto: "América RJ", cidade: "Rio de Janeiro", pais: "Brazil", escudo_url: "a.png", api_id: "13104", aliases: [] };
    const repetida = { id: 721, nome: "America Football Club (Rio de Janeiro)", cidade: "Não informado", pais: "Não informado", escudo_url: "b.png", api_id: null, aliases: [] };
    state.originals = [certa];
    for (const rows of [[repetida], [repetida, certa]]) {
      state.cacheRows = rows;
      state.serverRows = [{ api_id: null, name: repetida.nome, city: "", country: "", logo: "b.png", source: "cache" }, { api_id: 13104, name: "América RJ", city: "Rio de Janeiro", country: "Brazil", logo: "a.png", source: "cache" }];
      const r = await searchClubsWithFallback("america football club");
      expect(r.map((c) => c.name)).toEqual(["América RJ"]);
    }
    // a ficha certa não carregou: a repetida continua na lista, o torcedor não fica sem o clube
    state.originals = [];
    state.cacheRows = [repetida];
    expect((await searchClubsWithFallback("america football club")).length).toBeGreaterThan(0);
  });

  it("'Operário Ferroviário' leva ao Operário do Paraná, nunca ao de Campo Grande", async () => {
    state.originals = [{ id: 37, nome: "Operario-PR", cidade: "Ponta Grossa, Paraná", pais: "Brazil", escudo_url: "p.png", api_id: "1223", aliases: [] }];
    state.serverRows = [{ api_id: 2217, name: "Operario Ferroviario", city: "Campo Grande", country: "Brazil", logo: "m.png", source: "api" }];
    const r = await searchClubsWithFallback("operário ferroviário");
    expect(r.map((c) => c.api_id)).toEqual([1223]);
  });
});
