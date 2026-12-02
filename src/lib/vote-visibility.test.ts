import { describe, expect, it } from "vitest";
import { isStaffViewer, ordinalPt, percentText, shouldShowVoteNumbers, VOTE_NUMBERS_FROM } from "./vote-visibility";

describe("quando o torcedor pode ver a quantidade de votos", () => {
  it("o limite é 10.000 votos no total", () => {
    expect(VOTE_NUMBERS_FROM).toBe(10_000);
  });

  it("torcedor comum: esconde até o censo passar do limite (e na dúvida também esconde)", () => {
    expect(shouldShowVoteNumbers({ censusOver: false, email: "fan@exemplo.com", role: null })).toBe(false);
    expect(shouldShowVoteNumbers({ censusOver: null, email: "fan@exemplo.com" })).toBe(false); // ainda carregando
    expect(shouldShowVoteNumbers({ censusOver: undefined })).toBe(false); // banco não respondeu
    expect(shouldShowVoteNumbers({ censusOver: true, email: "fan@exemplo.com", role: "user" })).toBe(true); // passou de 10.000: liga sozinho
  });

  it("o e-mail master e o admin veem tudo, sempre", () => {
    expect(shouldShowVoteNumbers({ censusOver: false, email: "betoborelli9@gmail.com" })).toBe(true);
    expect(shouldShowVoteNumbers({ censusOver: false, email: "BetoBorelli9@Gmail.com" })).toBe(true);
    expect(shouldShowVoteNumbers({ censusOver: false, email: "x@y.com", role: "admin" })).toBe(true);
    expect(shouldShowVoteNumbers({ censusOver: null, email: "x@y.com", role: "ADMIN" })).toBe(true);
    expect(isStaffViewer("fan@exemplo.com", "user")).toBe(false);
    expect(isStaffViewer(null, null)).toBe(false);
  });

  it("porcentagem e posição no lugar do número", () => {
    expect(percentText(21, 107)).toBe("20%");
    expect(percentText(1, 1000)).toBe("<1%");
    expect(percentText(0, 107)).toBeNull();
    expect(percentText(5, 0)).toBeNull();
    expect(percentText(5, null)).toBeNull();
    expect(ordinalPt(6)).toBe("6º");
    expect(ordinalPt(0)).toBe("1º");
  });
});
