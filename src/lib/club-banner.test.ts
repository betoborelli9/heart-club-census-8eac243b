import { describe, expect, it } from "vitest";
import { bannerMessage, qrMatrix } from "./club-banner";

describe("banner com QR Code do clube", () => {
  it("QR Code com correção alta (aguenta o escudo no meio) e tamanho que o celular lê de longe", () => {
    const m = qrMatrix("https://votenoseutime.com.br/time/atletico-madrid-530");
    expect(m.length).toBeGreaterThanOrEqual(33);
    expect(m.length).toBeLessThanOrEqual(45);
    expect(m.every((row) => row.length === m.length)).toBe(true);
    expect(m[0][0] && m[0][6] && m[6][0]).toBe(true); // quadrado de canto
  });

  it("mensagem do WhatsApp leva o nome do clube e o link", () => {
    const t = bannerMessage("CRAC", "https://votenoseutime.com.br/time/crac-10671");
    expect(t).toContain("CRAC");
    expect(t).toContain("https://votenoseutime.com.br/time/crac-10671");
  });
});
