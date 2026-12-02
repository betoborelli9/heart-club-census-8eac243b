import { describe, expect, it } from "vitest";
import { entryAccent, cleanHex, luminance, HEART_ORANGE } from "./entry-accent";

describe("cor do time na porta de entrada", () => {
  it("usa a cor oficial do clube (cada clube com a sua)", () => {
    expect(entryAccent({ cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" }).main).toBe("#FF0000"); // Vila Nova: vermelho, nunca verde
    expect(entryAccent({ cor_primaria: "#006633", cor_secundaria: "#FFFFFF" }).main).toBe("#006633"); // Goiás: verde, nunca vermelho
    expect(entryAccent({ cor_primaria: "#FF0000", cor_secundaria: "#000000" }).main).toBe("#FF0000"); // Atlético-GO
  });

  it("primária branca (Corinthians) cai para a secundária que aparece; preta também", () => {
    expect(entryAccent({ cor_primaria: "#FFFFFF", cor_secundaria: "#000000" }).main).toBe(HEART_ORANGE); // nenhuma aparece no escuro
    expect(entryAccent({ cor_primaria: "#FFFFFF", cor_secundaria: "#1E90FF" }).main).toBe("#1E90FF");
    expect(entryAccent({ cor_primaria: "#000000", cor_secundaria: "#C60C30" }).main).toBe("#C60C30");
  });

  it("sem cor no cadastro: laranja do Heart Club", () => {
    expect(entryAccent(null).main).toBe(HEART_ORANGE);
    expect(entryAccent({ cor_primaria: null }).main).toBe(HEART_ORANGE);
    expect(entryAccent({ cor_primaria: "vermelho" }).main).toBe(HEART_ORANGE); // lixo não vira cor
    expect(entryAccent(null).strip).toHaveLength(4);
  });

  it("a faixa do topo tem 4 fatias com as cores do time", () => {
    expect(entryAccent({ cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" }).strip).toEqual(["#FF0000", "#FFFFFF", "#FF0000", "#FFFFFF"]);
    expect(entryAccent({ cor_primaria: "#FF0000" }).strip).toEqual(["#FF0000", "#FF0000", "#FF0000", "#FF0000"]);
  });

  it("aceita #abc e rejeita o que não é cor", () => {
    expect(cleanHex("#f00")).toBe("#FF0000");
    expect(cleanHex("red")).toBeNull();
    expect(cleanHex("#12345")).toBeNull();
    expect(luminance("#000000")).toBe(0);
    expect(luminance("#FFFFFF")).toBeCloseTo(1, 3);
  });
});
