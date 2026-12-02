import { describe, expect, it } from "vitest";
import { stripePolygons, teamPalette, textOn, STRIPE_ANGLE_DEG, STRIPE_GAP, STRIPE_WIDTH } from "./team-palette";

describe("cores do time no visual novo", () => {
  it("Vila Nova: vermelho com listras brancas — nunca verde", () => {
    const p = teamPalette({ cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" });
    expect(p.primary).toBe("#FF0000");
    expect(p.stripes).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
    expect(p.accent).toBe("#FF0000");
    expect(p.onPrimary).toBe("#FFFFFF");
    expect(JSON.stringify(p)).not.toMatch(/#00[6-9A-F][0-9A-F]{3}/i); // nenhum verde escuro
  });

  it("Goiás: verde com listras brancas — nunca vermelho", () => {
    const p = teamPalette({ cor_primaria: "#006633", cor_secundaria: "#FFFFFF" });
    expect(p.primary).toBe("#006633");
    expect(p.stripes).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
    expect(p.strip).toEqual(["#006633", "#FFFFFF", "#006633", "#FFFFFF"]);
    expect(JSON.stringify(p)).not.toMatch(/#FF0000|#C60C30/i);
  });

  it("Flamengo é rubro-negro: vermelho com listras PRETAS — nunca branco (cores do cadastro: #C60C30 e #000000)", () => {
    const p = teamPalette({ cor_primaria: "#C60C30", cor_secundaria: "#000000" });
    expect(p.primary).toBe("#C60C30");
    expect(p.stripes).toEqual(["#000000", "#000000", "#000000"]);
    expect(p.strip).toEqual(["#C60C30", "#000000", "#C60C30", "#000000"]);
    // nenhum branco nas listras, na faixa do topo nem no destaque (o texto do banner é branco de propósito)
    expect(JSON.stringify({ s: p.stripes, f: p.strip, a: p.accent }).toLowerCase()).not.toContain("#ffffff");
    expect(p.accent).toBe("#C60C30");
  });

  it("time tricolor (ex.: São Paulo): cada listra pega uma das cores secundárias", () => {
    const p = teamPalette({ cor_primaria: "#E30613", cor_secundaria: "#FFFFFF", cor_terciaria: "#000000" });
    expect(p.stripes).toEqual(["#FFFFFF", "#000000", "#FFFFFF"]);
    const q = teamPalette({ cor_primaria: "#E30613", cor_secundaria: "#FFFFFF", cor_terciaria: "#000000", cor_quarta: "#FFD700" });
    expect(q.stripes).toEqual(["#FFFFFF", "#000000", "#FFD700"]);
  });

  it("primária branca (Corinthians): texto escuro no banner e destaque que aparece no escuro", () => {
    const p = teamPalette({ cor_primaria: "#FFFFFF", cor_secundaria: "#000000" });
    expect(p.onPrimary).toBe("#0A0A0A");
    expect(textOn("#FFFFFF")).toBe("#0A0A0A");
    expect(textOn("#006633")).toBe("#FFFFFF");
    expect(p.hasColors).toBe(true);
  });

  it("sem cor no cadastro: laranja do Heart Club, listras brancas", () => {
    const p = teamPalette(null);
    expect(p.hasColors).toBe(false);
    expect(p.primary).toBe("#FF5500");
    expect(p.stripes).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
  });

  it("listras: 38°, coladas (13 px de largura, 7 de vão), saindo da lateral direita até o fim do banner", () => {
    expect(STRIPE_ANGLE_DEG).toBe(38);
    expect(STRIPE_WIDTH).toBe(13);
    expect(STRIPE_GAP).toBe(7);
    const polys = stripePolygons(280, 200, 70).map((s) => s.split(" ").map((p) => p.split(",").map(Number)));
    expect(polys).toHaveLength(3);
    for (const poly of polys) {
      expect(poly[0][1]).toBe(200); // encosta na borda de baixo
      expect(poly[1][1]).toBe(200);
      expect(poly[2][0]).toBe(280); // e na lateral direita
      expect(poly[3][0]).toBe(280);
      // inclinação ~38° em relação à horizontal
      const slope = (poly[0][1] - poly[3][1]) / (poly[3][0] - poly[0][0]);
      expect(Math.atan(slope) * (180 / Math.PI)).toBeCloseTo(38, 0);
    }
    // uma listra depois da outra, sem sobrepor
    expect(polys[1][0][0]).toBeGreaterThan(polys[0][1][0]);
    expect(polys[2][0][0]).toBeGreaterThan(polys[1][1][0]);
  });
});
