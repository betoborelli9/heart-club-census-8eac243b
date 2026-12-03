/**
 * [CAMINHO]: src/lib/quem-manda.ts
 * [MÓDULO]: "Quem manda no mundo?" (visual novo) — lógica pura: agrupa os votos por lugar, acha o time que manda (o mais votado),
 * trata EMPATE (vários times no topo), soma países em continentes e conta o ranking mundial de times.
 * Entrada: linhas da função do banco `get_dominant_clubs` ({ region, club, votes, total }). Nunca inventa dado.
 */
import { countryNameToIso2 } from "@/lib/country-iso";

export type DomRow = { region: string; club: string; votes: number; total: number };
export type ClubShare = { club: string; votes: number; share: number };
export type Region = {
  /** chave normalizada (sem acento/caixa) — serve para achar o lugar no mapa */
  key: string;
  region: string;
  total: number;
  /** do mais votado para o menos votado */
  clubs: ClubShare[];
  /** os times no topo (mais de um = empate) */
  leaders: string[];
  tie: boolean;
};

/** Lugar com poucos votos: em vez de "100%" mostramos "bandeira fincada" (sem número que desanima ou engana). */
export const SMALL_SAMPLE = 5;

export const normKey = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

const UNKNOWN = new Set(["nao informado", "não informado", "n a", "na", "unknown", ""]);

export const isUnknownPlace = (region: string) => UNKNOWN.has(normKey(region)) || UNKNOWN.has((region || "").trim().toLowerCase());

function build(region: string, total: number, votesByClub: Map<string, number>): Region {
  const clubs = [...votesByClub.entries()]
    .map(([club, votes]) => ({ club, votes, share: total > 0 ? votes / total : 0 }))
    .sort((a, b) => b.votes - a.votes || a.club.localeCompare(b.club));
  const top = clubs[0]?.votes ?? 0;
  const leaders = top > 0 ? clubs.filter((c) => c.votes === top).map((c) => c.club) : [];
  return { key: normKey(region), region, total, clubs, leaders, tie: leaders.length > 1 };
}

/** Agrupa as linhas por lugar. O total vem do banco (inclui os times que ficaram fora do "top N" de cada lugar). */
export function groupRegions(rows: DomRow[]): Region[] {
  const byRegion = new Map<string, { total: number; clubs: Map<string, number> }>();
  for (const r of rows ?? []) {
    if (!r?.region || !r?.club || isUnknownPlace(r.region)) continue;
    const votes = Number(r.votes) || 0;
    if (votes <= 0) continue;
    const cur = byRegion.get(r.region) ?? { total: Number(r.total) || 0, clubs: new Map<string, number>() };
    cur.total = Math.max(cur.total, Number(r.total) || 0);
    cur.clubs.set(r.club, (cur.clubs.get(r.club) ?? 0) + votes);
    byRegion.set(r.region, cur);
  }
  return [...byRegion.entries()]
    .map(([region, v]) => build(region, Math.max(v.total, [...v.clubs.values()].reduce((a, b) => a + b, 0)), v.clubs))
    .sort((a, b) => b.total - a.total || a.region.localeCompare(b.region));
}

/** Junta vários lugares num só (ex.: países → continente, ou o mundo inteiro): soma votos e totais por time. */
export function mergeRegions(label: string, regions: Region[]): Region {
  const votes = new Map<string, number>();
  let total = 0;
  for (const r of regions) {
    total += r.total;
    for (const c of r.clubs) votes.set(c.club, (votes.get(c.club) ?? 0) + c.votes);
  }
  return build(label, total, votes);
}

/** Ranking mundial dos times (soma de todos os lugares). */
export function worldClubs(regions: Region[]): ClubShare[] {
  return mergeRegions("world", regions).clubs;
}

// ───────────────────────── continentes ─────────────────────────
export type ContinentId = "africa" | "asia" | "europe" | "north_america" | "south_america" | "oceania";
export const CONTINENT_IDS: ContinentId[] = ["south_america", "north_america", "europe", "africa", "asia", "oceania"];

const SETS: Record<ContinentId, string> = {
  africa: "DZ AO BJ BW BF BI CM CV CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU MA MZ NA NE NG RW ST SN SC SL SO ZA SS SD TZ TG TN UG ZM ZW EH YT RE SH",
  asia: "AF BH BD BT BN KH CN HK IN ID IR IQ IL JP JO KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TM AE UZ VN YE",
  // Turquia, Chipre, Geórgia, Armênia e Azerbaijão entram na Europa (mesma entidade do futebol europeu: UEFA)
  europe: "AL AD AT BY BE BA BG HR CZ DK EE FO FI FR DE GI GR HU IS IE IM IT XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SE CH UA GB VA JE GG AX SJ TR CY GE AM AZ",
  north_america: "AG BS BB BZ CA CR CU DM DO SV GD GT HT HN JM MX NI PA KN LC VC TT US PR GL BM AW CW SX KY TC VG VI AI MS GP MQ BL MF PM BQ",
  south_america: "AR BO BR CL CO EC GY PY PE SR UY VE FK GF",
  oceania: "AU FJ KI MH FM NR NZ PW PG WS SB TO TV VU NC PF GU AS MP CK NU TK WF PN NF CC CX",
};

const CONTINENT_BY_ISO2: Record<string, ContinentId> = {};
for (const id of Object.keys(SETS) as ContinentId[]) for (const code of SETS[id].split(" ")) CONTINENT_BY_ISO2[code] = id;

/** Continente de um país (aceita nome em PT/EN/ES, ISO2 ou ISO3). null se não reconhecer. */
export function continentOf(country: string | null | undefined): ContinentId | null {
  const iso2 = countryNameToIso2(country);
  return iso2 ? CONTINENT_BY_ISO2[iso2] ?? null : null;
}

/** Continentes com voto, cada um com o time que manda lá (soma dos países). Países que não achamos ficam de fora. */
export function continentRegions(countries: Region[]): (Region & { id: ContinentId })[] {
  const by = new Map<ContinentId, Region[]>();
  for (const c of countries) {
    const id = continentOf(c.region);
    if (!id) continue;
    by.set(id, [...(by.get(id) ?? []), c]);
  }
  return CONTINENT_IDS.filter((id) => by.has(id))
    .map((id) => ({ ...mergeRegions(id, by.get(id)!), id }))
    .sort((a, b) => b.total - a.total);
}

/** Países de um continente. */
export function countriesOf(id: ContinentId, countries: Region[]): Region[] {
  return countries.filter((c) => continentOf(c.region) === id);
}

/** Texto curto de quanto o time domina o lugar: "42%", ou null quando a amostra é pequena (a tela mostra "bandeira fincada"). */
export function shareLabel(r: Region, club?: ClubShare): string | null {
  const c = club ?? r.clubs[0];
  if (!c || r.total < SMALL_SAMPLE) return null;
  const p = c.share * 100;
  return p < 1 ? "<1%" : `${Math.round(p)}%`;
}
