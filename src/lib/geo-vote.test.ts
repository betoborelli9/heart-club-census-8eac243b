import { describe, expect, it } from "vitest";
import { SOURCES, voteCity } from "../../supabase/functions/_shared/geo-vote";

const g = (cidade: string | null, estado: string | null = "Goiás", pais: string | null = "Brasil", lat: number | null = -16.7) => ({ cidade, estado, pais, lat, lng: lat === null ? null : -49.2 });

describe("cidade do torcedor por maioria", () => {
  it("caso real (Vivo de Goiânia): uma fonte diz Poços de Caldas, as outras Goiânia → Goiânia, com acento", () => {
    expect(voteCity([g("Poços de Caldas", "Minas Gerais"), g("Goiania", "Goias"), g("Goiânia"), g("Goiânia")])).toEqual({ cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: -16.7, lng: -49.2 });
  });
  it("caso real com 7 fontes, duas erradas: 5 a 2 para Goiânia", () => {
    const mg = g("Poços de Caldas", "Minas Gerais");
    expect(voteCity([mg, g("Goiania"), mg, g("Goiânia"), g("Goiânia"), g("Goiânia"), g("Goiânia")])).toMatchObject({ cidade: "Goiânia", estado: "Goiás" });
  });
  it("sem acordo não chuta: cidade nula (a tela pergunta), mas o país fica", () => {
    expect(voteCity([g("Anápolis"), g("Goiânia"), null, null])).toMatchObject({ cidade: null, estado: null, pais: "Brasil", lat: null });
    expect(voteCity([g("Anápolis"), g("Goiânia"), g("Anapolis"), g("Goiania")]).cidade).toBeNull(); // 2 a 2
    expect(voteCity([g("Goiânia"), null, null, null]).cidade).toBeNull(); // uma fonte só não basta
    expect(voteCity([null, null]).cidade).toBeNull();
  });
  it("lê cada serviço, inclusive fora do Brasil e com resposta quebrada", () => {
    const [who, js, info, db] = SOURCES;
    expect(db.read({ city: "Goiânia (Setor Bueno)", stateProv: "Goiás", countryName: "Brazil" })).toMatchObject({ cidade: "Goiânia", pais: "Brasil" });
    expect(who.read({ success: false, message: "limit" }).cidade).toBeNull();
    expect(js.read({ city: "Lisbon", region: "Lisbon", country: "Portugal", latitude: "38.7", longitude: "-9.1" })).toMatchObject({ cidade: "Lisbon", lat: 38.7 });
    expect(info.read({ city: "Goiânia", region: "Goiás", country: "BR", loc: "-16.67,-49.25" })).toEqual({ cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: -16.67, lng: -49.25 });
    for (const s of SOURCES) expect(s.read({})).toEqual({ cidade: null, estado: null, pais: null, lat: null, lng: null });
  });
});
