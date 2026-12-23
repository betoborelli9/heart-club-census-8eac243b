import { describe, expect, it, vi } from "vitest";
vi.mock("@/integrations/supabase/client", () => ({ supabase: {} }));
import { verdict, type Panel } from "./CensusPanel";

const p = (novos: number, novos_todas: number): Panel => ({ total: 478, areas: [], escolaridade: [], medindo_desde: null, novos, novos_tres: novos_todas, novos_todas, etapas: [] });

describe("aviso da escolaridade no Admin (antes: 11 de 34 = 32%)", () => {
  it("pouca gente não conclui nada; queda grande avisa; igual ou melhor fica tranquilo", () => {
    expect(verdict(p(10, 0)).kind).toBe("poucos");
    expect(verdict(p(100, 15)).kind).toBe("caiu");
    expect(verdict(p(100, 15)).text).toContain("32% para 15%");
    expect(verdict(p(100, 30)).kind).toBe("ok");
    expect(verdict(p(100, 45)).kind).toBe("ok");
  });
});
