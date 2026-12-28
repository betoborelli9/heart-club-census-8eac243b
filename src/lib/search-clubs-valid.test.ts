import { describe, it, expect } from "vitest";
import { isValidClubName, isYouthTeam } from "./search-clubs";

describe("isValidClubName", () => {
  it("aceita clubes que começam com 'Na' (Náutico, Nacional, Napoli, Nantes)", () => {
    for (const n of ["Nautico Recife", "Náutico", "Nacional", "Napoli", "Nantes", "Nacional Potosi", "Testaccio"]) {
      expect(isValidClubName(n), n).toBe(true);
    }
  });

  it("continua barrando lixo e placeholders", () => {
    for (const n of ["na", "NA", "N/A", "n/a", "teste", "Teste 123", "xxx", "Seu clube", "Selecione...", "Novo time", "Nenhum", "sem nome", "12", "ab"]) {
      expect(isValidClubName(n), n).toBe(false);
    }
  });
});

describe("time reserva não aparece na busca", () => {
  it.each(["Inter Miami II", "New York RB III", "Real Sociedad B", "Boca Juniors Res.", "Bolton Wanderers Reserves"])("%s sai", (n) => expect(isYouthTeam(n)).toBe(true));
  it.each(["Inter Miami", "Botafogo PB", "XV de Piracicaba", "RB Bragantino", "Atlético Mineiro W", "Club Brugge KV"])("%s fica", (n) => expect(isYouthTeam(n)).toBe(false));
});
