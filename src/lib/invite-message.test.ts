import { describe, expect, it } from "vitest";
import i18next from "i18next";
import pt from "@/locales/pt.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";
import { buildInviteText, inviterFirstName } from "./invite-message";

const LOCALES: Record<string, any> = { pt, en, es };
const tFor = async (lng: string) => {
  const i = i18next.createInstance();
  await i.init({ lng, resources: { [lng]: { translation: LOCALES[lng] } }, interpolation: { escapeValue: false } });
  return (k: string, o?: any) => i.t(k, o) as string;
};

describe("inviterFirstName", () => {
  it("primeiro nome, com a inicial maiúscula", () => {
    expect(inviterFirstName("beto borelli")).toBe("Beto");
    expect(inviterFirstName("  ANA  Paula ")).toBe("Ana");
  });
  it("vazio, nulo e o genérico 'Torcedor' viram vazio", () => {
    expect(inviterFirstName("")).toBe("");
    expect(inviterFirstName(null)).toBe("");
    expect(inviterFirstName("Torcedor")).toBe("");
  });
});

describe("buildInviteText", () => {
  it("pt neutro: nome, sem clube", async () => {
    const t = await tFor("pt");
    const msg = buildInviteText(t, { kind: "neutral", name: "Beto Borelli", club: "Vila Nova" });
    expect(msg).toBe(
      "🧡 Beto está te convidando a votar no Heart Club, o maior censo de torcidas do mundo!\n\nVote no time do seu coração e mostre a força da sua torcida. É grátis e leva menos de 1 minuto 👇",
    );
  });
  it("pt mesmo time: cita o clube", async () => {
    const t = await tFor("pt");
    expect(buildInviteText(t, { kind: "club", name: "Beto", club: "Vila Nova" })).toBe(
      "🧡 Beto está te convidando a votar no Heart Club!\n\nAjude o Vila Nova a dominar a sua região. É grátis e leva menos de 1 minuto 👇",
    );
  });
  it("'mesmo time' sem clube conhecido cai no neutro (nunca 'Ajude o  a dominar')", async () => {
    const t = await tFor("pt");
    const msg = buildInviteText(t, { kind: "club", name: "Beto", club: "" });
    expect(msg).toContain("o maior censo de torcidas do mundo");
    expect(msg).not.toContain("Ajude");
  });
  it("sem nome: 'Um amigo' / 'A friend' / 'Un amigo', sem undefined nem chaves", async () => {
    const want: Record<string, string> = { pt: "Um amigo", en: "A friend", es: "Un amigo" };
    for (const lng of ["pt", "en", "es"]) {
      const t = await tFor(lng);
      for (const kind of ["neutral", "club"] as const) {
        const msg = buildInviteText(t, { kind, name: "", club: "Vila Nova" });
        expect(msg).toContain(want[lng]);
        expect(msg).not.toMatch(/undefined|\{\{/);
        expect(msg.endsWith("👇")).toBe(true);
      }
    }
  });
  it("o texto neutro nunca cita clube nem promete prêmio, nos 3 idiomas", async () => {
    for (const lng of ["pt", "en", "es"]) {
      const t = await tFor(lng);
      const msg = buildInviteText(t, { kind: "neutral", name: "Ana", club: "Palmeiras" });
      expect(msg).not.toMatch(/Palmeiras|prêmio|premio|reward|Diamante|Diamond/i);
      expect(msg).toContain("Heart Club");
    }
  });
});
