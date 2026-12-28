// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";

// Regra do dono: qualquer clube do mundo tem cor no banner. Sem cor no clubes_cache, o hook tenta
// club_colors e depois enrich-club-colors (como o useClubTheme de antes do layout novo) — nunca
// fica preso no laranja só porque a busca veio sem cor (caso Goiânia no cartão "Seu voto").
const cacheQueue: any[][] = [];
let ccRow: any = null;
let enrichedClub: any = null;
const invoke = vi.fn(async () => ({ data: enrichedClub ? { success: true, club: enrichedClub } : { success: false }, error: null }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (t: string) => {
      if (t === "club_colors") {
        return { select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: ccRow }) }) }) };
      }
      return {
        select: () => ({
          ilike: () => ({
            order: () => ({
              order: () => ({
                limit: async () => ({ data: cacheQueue.shift() ?? [] }),
              }),
            }),
            limit: async () => ({ data: cacheQueue.shift() ?? [] }),
          }),
        }),
      };
    },
    functions: { invoke: (...a: any[]) => (invoke as any)(...a) },
  },
}));

import { __clearTeamPaletteCache, useTeamPalette } from "./useTeamPalette";

const baseRow = {
  nome_curto: "GOI", mascote: null, cidade: "Goiânia", fundado: 1938, estadio_nome: "Estádio Olímpico",
  estadio_capacidade: 13000, tem_feminino: null, api_id: "999", escudo_url: "x/goiania.png",
  cor_primaria: null, cor_secundaria: null, cor_terciaria: null, cor_quarta: null,
};

describe("useTeamPalette — cores de qualquer clube", () => {
  beforeEach(() => {
    cacheQueue.length = 0;
    ccRow = null;
    enrichedClub = null;
    invoke.mockClear();
    __clearTeamPaletteCache();
  });

  it("com cor no cadastro, usa na hora e NÃO chama o enriquecimento", async () => {
    cacheQueue.push([{ ...baseRow, cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" }]);
    const { result } = renderHook(() => useTeamPalette("Vila Nova"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.palette.primary).toBe("#FF0000");
    expect(result.current.palette.stripes).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
    expect(invoke).not.toHaveBeenCalled();
  });

  it("sem cor no cadastro nem em club_colors: enriquece e volta com as cores das fontes", async () => {
    cacheQueue.push([{ ...baseRow }]);
    enrichedClub = { ...baseRow, cor_primaria: "#111111", cor_secundaria: "#FFFFFF" };
    ccRow = null;
    const { result } = renderHook(() => useTeamPalette("Goiânia Esporte Clube"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(invoke).toHaveBeenCalledWith("enrich-club-colors", expect.objectContaining({ body: expect.objectContaining({ club_name: "Goiânia Esporte Clube" }) }));
    expect(result.current.palette.primary).toBe("#111111");
    expect(result.current.palette.stripes).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
    expect(result.current.crest).toBe("x/goiania.png");
  });

  it("nome variante: cadastro como 'Goiânia' é achado votando como 'Goiânia Esporte Clube'", async () => {
    cacheQueue.push([]); // nome exato não acha
    cacheQueue.push([{ ...baseRow, nome: "Goiânia", cor_primaria: "#111111", cor_secundaria: "#FFFFFF" }]); // fallback por token
    const { result } = renderHook(() => useTeamPalette("Goiânia Esporte Clube"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.palette.primary).toBe("#111111");
    expect(invoke).not.toHaveBeenCalled();
  });

  it("clube fora do cadastro NUNCA usa os dados de um parecido (Inter Miami x Inter de Limeira)", async () => {
    const limeira = { ...baseRow, nome: "Inter De Limeira", nome_curto: "Inter", apelido: "Leão da Paulista", cor_primaria: "#000000", cor_secundaria: "#FFFFFF" };
    cacheQueue.push([]); // nome exato não acha
    cacheQueue.push([limeira]); // palavra "inter" acha outro clube
    enrichedClub = { ...baseRow, nome: "Inter Miami", apelido: null, cor_primaria: "#F7B5CD", cor_secundaria: "#231F20" };
    const { result } = renderHook(() => useTeamPalette("Inter Miami"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.palette.primary).toBe("#F7B5CD");
    expect(result.current.nickname).toBeNull();
  });

  it("sem cor no cache mas com cor em club_colors: usa a de lá, sem enriquecer", async () => {
    cacheQueue.push([{ ...baseRow }]);
    ccRow = { primary_color: "006633", secondary_color: "#FFFFFF" };
    const { result } = renderHook(() => useTeamPalette("Goiás"));
    await waitFor(() => expect(result.current.loaded).toBe(true));
    expect(result.current.palette.primary).toBe("#006633");
    expect(invoke).not.toHaveBeenCalled();
  });
});
