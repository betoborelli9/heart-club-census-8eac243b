import { describe, expect, it } from "vitest";
import { ambassadorLevel } from "./badges";

describe("nível do embaixador (uma fonte só)", () => {
  it("abaixo de 10 é Recruta, faltando para Bronze", () => {
    const l = ambassadorLevel(0);
    expect(l.current.label).toBe("Recruta");
    expect(l.next?.label).toBe("Bronze");
    expect(l.toNext).toBe(10);
    expect(l.track.map((s) => s.label)).toEqual(["Recruta", "Bronze", "Prata", "Ouro"]);
  });
  it("10 = Bronze, 50 = Prata, 100 = Ouro", () => {
    expect(ambassadorLevel(10).current.label).toBe("Bronze");
    expect(ambassadorLevel(49).toNext).toBe(1);
    expect(ambassadorLevel(50).current.label).toBe("Prata");
    expect(ambassadorLevel(100).current.label).toBe("Ouro");
  });
  it("depois do Ouro a trilha mostra a Lenda; na Lenda não há próximo", () => {
    expect(ambassadorLevel(100).track.map((s) => s.label)).toEqual(["Bronze", "Prata", "Ouro", "Lenda"]);
    const l = ambassadorLevel(600);
    expect(l.current.label).toBe("Lenda");
    expect(l.next).toBeNull();
    expect(l.progress).toBe(100);
  });
});
