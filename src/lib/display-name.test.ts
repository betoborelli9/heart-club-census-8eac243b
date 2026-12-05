import { describe, expect, it } from "vitest";
import { checkDisplayName } from "@/lib/display-name";

describe("Seu nome: regras", () => {
  it("aceita nome normal e limpa espaços", () => {
    expect(checkDisplayName("  Vinicius   Borelli ")).toEqual({ ok: true, value: "Vinicius Borelli" });
    expect(checkDisplayName("Zé")).toEqual({ ok: true, value: "Zé" });
  });
  it("não confunde sobrenome com palavrão (palavra inteira, sem acento)", () => {
    expect(checkDisplayName("Ana Cunha").ok).toBe(true);
    expect(checkDisplayName("Rolando Assis").ok).toBe(true);
  });
  it("recusa curto, longo, e-mail, link e palavrão", () => {
    expect(checkDisplayName("V")).toEqual({ ok: false, reason: "short" });
    expect(checkDisplayName("a".repeat(41))).toEqual({ ok: false, reason: "long" });
    expect(checkDisplayName("vini@gmail.com")).toEqual({ ok: false, reason: "email" });
    expect(checkDisplayName("compre em www.site.com")).toEqual({ ok: false, reason: "link" });
    expect(checkDisplayName("Porra Louca")).toEqual({ ok: false, reason: "bad" });
    expect(checkDisplayName("CARALHÔ")).toEqual({ ok: false, reason: "bad" });
  });
});
