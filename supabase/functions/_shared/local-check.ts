// Regras puras do robô que confere cidade e bairro digitados fora da lista (sem rede, testáveis).

export const key = (v?: string | null) =>
  (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const SHORT: Record<string, string> = { jd: "jardim", vl: "vila", pq: "parque", res: "residencial", cj: "conjunto", st: "setor", sta: "santa", sto: "santo", ch: "chacara", lot: "loteamento" };
// "Bueno" e "Setor Bueno", "Jundiai" e "Bairro Jundiaí" são o mesmo lugar
const GENERIC = new Set(["bairro", "setor", "distrito", "barrio", "colonia", "neighborhood", "quartier"]);

export function core(name?: string | null) {
  const words = key(name).split(" ").map((w) => SHORT[w] ?? w);
  const rest = words.filter((w) => !GENERIC.has(w));
  return (rest.length ? rest : words).join(" ");
}

/** 1 = igual; tolera erro de digitação ("Jundaí" x "Jundiaí"). */
export function similarity(a?: string | null, b?: string | null) {
  const x = core(a), y = core(b);
  if (!x || !y) return 0;
  if (x === y) return 1;
  let prev = Array.from({ length: y.length + 1 }, (_, i) => i);
  for (let i = 1; i <= x.length; i++) {
    const row = [i];
    for (let j = 1; j <= y.length; j++) row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    prev = row;
  }
  return 1 - prev[y.length] / Math.max(x.length, y.length);
}

type Place = { name?: string; addresstype?: string; lat?: string; lon?: string; address?: Record<string, string> };
export type Found = { nome: string; estado: string | null; pais: string | null; lat: number; lng: number };

const CITY = new Set(["city", "town", "village", "municipality", "hamlet"]);
const HOOD = new Set(["city", "town", "suburb", "neighbourhood", "quarter", "city_district", "district", "borough", "residential", "hamlet", "village", "locality", "allotments"]);
const CITY_KEYS = ["city", "town", "village", "municipality", "county", "state_district", "state"];
const MIN = 0.84;

const toFound = (p: Place): Found => ({ nome: p.name!, estado: p.address?.state ?? null, pais: p.address?.country ?? null, lat: Number(p.lat), lng: Number(p.lon) });

function best(places: Place[], wanted: string, ok: (p: Place) => boolean) {
  const ranked = places
    .filter((p) => p.name && Number.isFinite(Number(p.lat)) && ok(p))
    .map((p) => ({ p, s: similarity(p.name, wanted) }))
    .filter((r) => r.s >= MIN)
    .sort((a, b) => b.s - a.s);
  return ranked.length ? toFound(ranked[0].p) : null;
}

export const pickCity = (places: Place[], wanted: string) => best(places, wanted, (p) => CITY.has(p.addresstype || ""));

/** O bairro só vale se o mapa disser que ele fica na cidade informada. */
export const pickHood = (places: Place[], wanted: string, city: string) =>
  best(places, wanted, (p) => HOOD.has(p.addresstype || "") && CITY_KEYS.some((k) => key(p.address?.[k]) === key(city)));

/** Resposta da IA: só vale com certeza alta e nome parecido com o que foi digitado. */
export function readAi(text: string, wanted: string): { existe: boolean; nome: string | null } | null {
  try {
    const d = JSON.parse(text.slice(text.indexOf("{"), text.lastIndexOf("}") + 1));
    if (typeof d.existe !== "boolean") return null;
    const nome = String(d.nome_oficial || "").trim().slice(0, 60);
    const sure = d.existe && d.certeza === "alta" && similarity(nome, wanted) >= 0.7;
    return { existe: sure, nome: sure ? nome : null };
  } catch {
    return null;
  }
}
