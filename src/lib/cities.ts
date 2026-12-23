/**
 * [CAMINHO]: src/lib/cities.ts
 * [MÓDULO]: Busca de cidade do censo. Brasil: base oficial de municípios do IBGE (5.571), num arquivo leve que só é baixado
 * quando o torcedor vai digitar a cidade (fica fora do pacote do site). Exterior: Mapbox, com espera de 300 ms na digitação.
 * Ignora acento e maiúscula: "anapolis", "Anápolis" e "ANAPOLIS" acham a mesma cidade.
 */
import { toCityContext } from "@/components/AddressModal";
import { hasBadWord } from "@/lib/display-name";
import { searchKey } from "@/lib/search-key";
import { UF_NAMES } from "@/lib/uf";

export type City = { name: string; country: string; state: string | null; center: number[] | null; /** digitada fora da lista: o robô conferir-local pesquisa */ typed?: boolean };
export type CityOption = { id: string; label: string; detail?: string; city: City };
type Row = [name: string, uf: string, lat: number, lng: number, capital?: 1];

const isBrazil = (country: string) => ["brasil", "brazil", "br"].includes(searchKey(country));

let base: Promise<{ row: Row; key: string }[]> | null = null;
/** Baixa a base do IBGE uma vez. Se a internet falhar, volta vazia e tenta de novo na próxima busca. */
export function loadBrazilCities() {
  base ??= fetch("/data/municipios-ibge.json")
    .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
    .then((rows: Row[]) => rows.map((row) => ({ row, key: searchKey(row[0]) })))
    .catch((e) => {
      console.warn("[CENSO] base do IBGE não carregou", e);
      base = null;
      return [];
    });
  return base;
}

/** Cidades do Brasil. Ordem: nome igual, estado detectado do torcedor, capitais, começo do nome, alfabética. */
export async function searchBrazil(query: string, nearState?: string | null, limit = 6): Promise<CityOption[]> {
  const q = searchKey(query);
  if (q.length < 2) return [];
  const near = searchKey(nearState || "");
  const found: { row: Row; score: number }[] = [];
  for (const { row, key } of await loadBrazilCities()) {
    const full = `${key} ${row[1].toLowerCase()}`; // aceita "anapolis go"
    const starts = full.startsWith(q);
    if (!starts && !full.includes(` ${q}`)) continue;
    const exact = key === q || full === q;
    const isNear = !!near && searchKey(UF_NAMES[row[1]]) === near;
    found.push({ row, score: (exact ? 8 : 0) + (starts ? 4 : 0) + (row[4] ? 2 : 0) + (isNear ? 1 : 0) });
  }
  return found
    .sort((a, b) => b.score - a.score || a.row[0].localeCompare(b.row[0], "pt-BR"))
    .slice(0, limit)
    .map(({ row: [name, uf, lat, lng] }) => ({
      id: `${name}-${uf}`,
      label: `${name} - ${uf}`,
      city: { name, country: "Brasil", state: UF_NAMES[uf], center: [lng, lat] },
    }));
}

/** Resultados do Mapbox: fora do Brasil sempre; do Brasil só quando a base do IBGE não carregou (`withBrazil`). */
export function worldOptions(features: any[], withBrazil: boolean, limit = 4): CityOption[] {
  const seen = new Set<string>();
  const out: CityOption[] = [];
  for (const f of features || []) {
    const city = toCityContext(f) as City;
    if (!city.name || (isBrazil(city.country) && !withBrazil)) continue;
    const id = searchKey(`${city.name} ${city.state || ""} ${city.country}`);
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({ id: `mundo-${id}`, label: `${city.name}, ${city.country}`, detail: city.state || undefined, city });
  }
  return out.slice(0, limit);
}

/** Texto livre (cidade ou bairro que não está na lista). Vai para mapas públicos, então só letras, números e pontuação de nome;
 *  palavrão ou texto vazio devolve null (usa o mesmo filtro do nome do torcedor). */
export function cleanPlaceName(raw: string): string | null {
  const v = (raw || "").replace(/[^\p{L}\p{M}\p{N} .,'’()\-/]/gu, " ").replace(/\s+/g, " ").trim().slice(0, 60);
  if (v.length < 2 || !/\p{L}/u.test(v) || hasBadWord(v, ["pinto", "rola", "veado", "piranha", "cacete"])) return null;
  return v;
}
