/**
 * [CAMINHO]: src/pages/MapaCalor.tsx
 * [STATUS]: PRODUÇÃO - VERSÃO 4.1 (FIX: TOOLTIP CROSS-CHECK NOME/SIGLA)
 * [CONTEXTO]: War Room Choropleth com polígonos reais.
 * [MÓDULOS]:
 * 1. Helpers e Normalização Geográfica.
 * 2. Geocoding e Cache (OSM/Overpass).
 * 3. Porteiro do Mapa (Trava de Integridade por CEP).
 * 4. Renderização Leaflet e GeoJSON (LOGICA DE LOOKUP CORRIGIDA).
 */

/* =====================================================================
 * MapaCalor.tsx — War Room Choropleth (Polígonos Reais)
 * Engine: react-leaflet + GeoJSON layers (sem bolinhas)
 * Tiles: CartoDB DarkMatter (preto absoluto)
 * Drill-down: Mundo (países) → Brasil (estados) → Estado (municípios) → Cidade (bairros)
 * Coloração coroplética por densidade de votos (laranja → vermelho escuro)
 * Tooltips com números completos via Intl.NumberFormat('pt-BR')
 * ===================================================================== */

import { useState, useEffect, useMemo, useCallback, useRef } from "react";
import { ChevronRight, MapPin, Search, Loader2, X, Plus, Minus, Crown, Megaphone, LocateFixed } from "lucide-react";
import { clubDisplayName, countryDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { MapContainer, TileLayer, GeoJSON, Tooltip as LTooltip, useMap } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import { percentText } from "@/lib/vote-visibility";
import { supabase } from "@/integrations/supabase/client";
import { ClubLogo } from "@/components/ClubLogo";
import { searchClubsLocal, ClubSearchResult } from "@/lib/search-clubs";
import { CLUBS_DATA } from "@/clubes-data";
import { fetchOfficialGoianiaNeighborhoodGeoJson, hasPreciseOverride } from "@/lib/official-neighborhoods";
import AddressModal from "@/components/AddressModal";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { countryNameToIso2, countryNameToIso3 } from "@/lib/country-iso";
import QuemManda from "@/components/mapa/QuemManda";

/* ---------- Helpers ---------- */

const NF = new Intl.NumberFormat("pt-BR");
const fmt = (n: number) => NF.format(Math.round(n));

function normalize(v: string): string {
  return (v || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

const REGION_ALIASES: Record<string, string[]> = {
  riade: ["riyadh", "riyadh region", "riyadh province", "ar riyad", "al riyadh"],
  riyadh: ["riade", "riyadh region", "riyadh province", "ar riyad", "al riyadh"],
  "riyadh region": ["riyadh", "riade", "ar riyad"],
  "riyadh province": ["riyadh", "riade", "ar riyad"],
  "ar riyad": ["riyadh", "riade"],
  "al riyadh": ["riyadh", "riade"],
  "arabia saudita": ["saudi arabia", "kingdom of saudi arabia"],
  "saudi arabia": ["arabia saudita", "kingdom of saudi arabia"],
  brasil: ["brazil", "br"],
  brazil: ["brasil", "br"],
  "estados unidos": ["usa", "united states", "united states of america"],
  "united states of america": ["usa", "united states", "estados unidos"],
  "reino unido": ["united kingdom", "england"],
  "united kingdom": ["reino unido", "england"],
};

const COUNTRY_NAME_TO_ISO2: Record<string, string> = {
  "saudi arabia": "SA",
  "arabia saudita": "SA",
  brazil: "BR",
  brasil: "BR",
  "united states of america": "US",
  "united states": "US",
  usa: "US",
  egypt: "EG",
  egito: "EG",
};

const REGION_SUFFIXES = [
  " region",
  " province",
  " state",
  " governorate",
  " emirate",
  " administrative region",
  " regiao",
  " provincia",
  " estado",
  " governadoria",
  " municipio",
  " municipality",
];

function regionLookupKeys(value: string): string[] {
  const base = normalize(value);
  const keys = new Set<string>();
  const add = (v?: string | null) => {
    const n = normalize(v || "");
    if (n) keys.add(n);
  };
  add(base);
  REGION_ALIASES[base]?.forEach(add);
  for (const suffix of REGION_SUFFIXES) {
    if (base.endsWith(suffix)) add(base.slice(0, -suffix.length));
  }
  return [...keys];
}

function countryIso2FromName(country: string): string | null {
  return countryNameToIso2(country);
}

/* Paleta War Room (laranja imediato → laranja profundo) */

// Escala laranja aprovada (visual novo): #F7A35C (pouco voto) -> #6E2A0B (muito voto). Sem brilho; com 1 voto o lugar já é pintado.
// Escala do mockup aprovado (tela 08, tokens --heat-1 a --heat-7): escuro = poucos votos, laranja claro = muitos. Com 1 voto o lugar já é pintado.
const HEAT_PALETTE = ["#2E1E14", "#3A2414", "#6B3210", "#8A3F0D", "#E85F00", "#FF6B00", "#FFB37A"];

// Escala invasora (Time Consultado): Lilás → Roxo
const INVADER_PALETTE = [
  "#e9c2ff",
  "#cf95ff",
  "#b066ff",
  "#9333ea",
  "#7322c2",
  "#561799",
  "#380c66",
];

function getColorByVotes(value: number, max: number, palette: string[] = HEAT_PALETTE): string {
  if (!value || !max) return "rgba(40,40,40,0.15)";
  if (value <= 1 || max <= 1) return palette[0];
  const t = Math.min(1, Math.max(0, Math.log(value) / Math.log(max)));
  const idx = Math.min(palette.length - 1, Math.floor(t * palette.length));
  return palette[idx];
}

const COUNTRY_DB_TO_GEO: Record<string, string> = {
  Brazil: "Brazil",
  USA: "United States of America",
  England: "United Kingdom",
  BR: "Brazil",
};

const COUNTRY_GEO_TO_DB: Record<string, string> = {
  Brazil: "Brazil",
  "United States of America": "USA",
  "United Kingdom": "England",
};

function heatLookupKeys(value: string, level: ViewLevel): string[] {
  const keys = new Set(regionLookupKeys(value));
  if (level === "world") {
    const dbName = COUNTRY_DB_TO_GEO[value] || COUNTRY_GEO_TO_DB[value];
    if (dbName) regionLookupKeys(dbName).forEach((key) => keys.add(key));
    const iso3 = countryNameToIso3(value) || (dbName ? countryNameToIso3(dbName) : null);
    if (iso3) {
      keys.add(normalize(iso3));
      const iso2 = countryNameToIso2(iso3);
      if (iso2) keys.add(normalize(iso2));
    }
  }
  return [...keys];
}

const UF_TO_NAME: Record<string, string> = {
  AC: "Acre",
  AL: "Alagoas",
  AP: "Amapá",
  AM: "Amazonas",
  BA: "Bahia",
  CE: "Ceará",
  DF: "Distrito Federal",
  ES: "Espírito Santo",
  GO: "Goiás",
  MA: "Maranhão",
  MT: "Mato Grosso",
  MS: "Mato Grosso do Sul",
  MG: "Minas Gerais",
  PA: "Pará",
  PB: "Paraíba",
  PR: "Paraná",
  PE: "Pernambuco",
  PI: "Piauí",
  RJ: "Rio de Janeiro",
  RN: "Rio Grande do Norte",
  RS: "Rio Grande do Sul",
  RO: "Rondônia",
  RR: "Roraima",
  SC: "Santa Catarina",
  SP: "São Paulo",
  SE: "Sergipe",
  TO: "Tocantins",
};

const NAME_TO_UF: Record<string, string> = Object.fromEntries(
  Object.entries(UF_TO_NAME).map(([k, v]) => [normalize(v), k]),
);

/* ---------- GeoJSON sources (cached) ---------- */

const GEO_URLS = {
  worldGeo: "https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson",
  brStates: "https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/brazil-states.geojson",
  brMunicipios: (uf: string) =>
    `https://raw.githubusercontent.com/tbrugz/geodata-br/master/geojson/geojs-${ufCode(uf)}-mun.json`,
};

function ufCode(uf: string): string {
  const codes: Record<string, string> = {
    AC: "12",
    AL: "27",
    AP: "16",
    AM: "13",
    BA: "29",
    CE: "23",
    DF: "53",
    ES: "32",
    GO: "52",
    MA: "21",
    MT: "51",
    MS: "50",
    MG: "31",
    PA: "15",
    PB: "25",
    PR: "41",
    PE: "26",
    PI: "22",
    RJ: "33",
    RN: "24",
    RS: "43",
    RO: "11",
    RR: "14",
    SC: "42",
    SP: "35",
    SE: "28",
    TO: "17",
  };
  return codes[uf] || "00";
}

const geoCache: Record<string, any> = {};

async function fetchGeo(url: string): Promise<any | null> {
  if (geoCache[url]) return geoCache[url];
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const json = await res.json();
    geoCache[url] = json;
    return json;
  } catch {
    return null;
  }
}

type GeoBbox = [number, number, number, number];

function bboxCenter(bbox: GeoBbox): [number, number] {
  return [(bbox[0] + bbox[1]) / 2, (bbox[2] + bbox[3]) / 2];
}

function leafletBoundsToBbox(bounds: L.LatLngBounds): GeoBbox {
  const sw = bounds.getSouthWest();
  const ne = bounds.getNorthEast();
  return [sw.lat, ne.lat, sw.lng, ne.lng];
}

/* ---------- Geocode ---------- */

const NOMINATIM_CACHE_KEY = "mapacalor_nominatim_v2";

interface GeocodeResult {
  center: [number, number];
  bbox?: GeoBbox;
  country?: string;
  countryCode?: string;
  state?: string;
  city?: string;
}

const nomCache = loadNomCache();

function loadNomCache(): Record<string, any> {
  try {
    return JSON.parse(localStorage.getItem("mapacalor_nominatim_v2") || "{}");
  } catch {
    return {};
  }
}

function readCachedGeocode(value: any): GeocodeResult | null {
  if (!value) return null;
  if (Array.isArray(value)) {
    const [lat, lng, bbox] = value;
    return { center: [lat, lng], bbox };
  }
  return value;
}

async function geocodePlace(query: string): Promise<GeocodeResult | null> {
  const key = normalize(`place:${query}`);
  const legacyKey = normalize(query);
  const cached = readCachedGeocode(nomCache[key] || nomCache[legacyKey]);
  if (cached) return cached;
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?format=json&limit=1&addressdetails=1&namedetails=1&q=${encodeURIComponent(query)}`,
      { headers: { "Accept-Language": "pt-BR,en" } },
    );
    const data = await res.json();
    if (data?.[0]) {
      const item = data[0];
      const lat = parseFloat(item.lat);
      const lng = parseFloat(item.lon);
      const bb = item.boundingbox?.map(parseFloat);
      const bbox: GeoBbox | undefined = bb ? [bb[0], bb[1], bb[2], bb[3]] : undefined;
      const address = item.address || {};
      const result: GeocodeResult = {
        center: [lat, lng],
        bbox,
        country: address.country,
        countryCode: address.country_code ? String(address.country_code).toUpperCase() : undefined,
        state: address.state || address.region || address.province || address.state_district,
        city: address.city || address.town || address.village || address.municipality || address.county,
      };
      nomCache[key] = result;
      try {
        localStorage.setItem(NOMINATIM_CACHE_KEY, JSON.stringify(nomCache));
      } catch {}
      return result;
    }
  } catch {}
  return null;
}

async function geocodeBounds(query: string): Promise<{ center: [number, number]; bbox?: GeoBbox } | null> {
  const r = await geocodePlace(query);
  return r ? { center: r.center, bbox: r.bbox } : null;
}

/* ---------- Overpass (OSM) ---------- */

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.openstreetmap.ru/api/interpreter",
];

const ovCache = loadOvCache();

function loadOvCache(): Record<string, any> {
  try {
    return JSON.parse(localStorage.getItem("mapacalor_overpass_v2") || "{}");
  } catch {
    return {};
  }
}

function saveOvCache() {
  try {
    localStorage.setItem("mapacalor_overpass_v2", JSON.stringify(ovCache));
  } catch {}
}

function assembleRings(ways: { id: number; geometry: { lat: number; lon: number }[] }[]): number[][][] {
  const rings: number[][][] = [];
  // Cidades pouco mapeadas no OSM (ex.: Bodø/Nordland) às vezes retornam "ways"
  // com geometria vazia ou degenerada — descarta antes de montar os anéis, senão
  // head/tail ficam undefined e o loop abaixo quebra silenciosamente.
  const remaining = ways
    .map((w) => (w.geometry || []).map((p) => [p.lon, p.lat] as number[]))
    .filter((seg) => seg.length >= 2);
  while (remaining.length) {
    let ring = remaining.shift()!;
    let extended = true;
    while (extended) {
      extended = false;
      const head = ring[0];
      const tail = ring[ring.length - 1];
      if (!head || !tail) break;
      for (let i = 0; i < remaining.length; i++) {
        const seg = remaining[i];
        const sH = seg[0];
        const sT = seg[seg.length - 1];
        if (!sH || !sT) continue;
        if (tail[0] === sH[0] && tail[1] === sH[1]) {
          ring = ring.concat(seg.slice(1));
          remaining.splice(i, 1);
          extended = true;
          break;
        }
        if (tail[0] === sT[0] && tail[1] === sT[1]) {
          ring = ring.concat(seg.slice().reverse().slice(1));
          remaining.splice(i, 1);
          extended = true;
          break;
        }
        if (head[0] === sT[0] && head[1] === sT[1]) {
          ring = seg.concat(ring.slice(1));
          remaining.splice(i, 1);
          extended = true;
          break;
        }
        if (head[0] === sH[0] && head[1] === sH[1]) {
          ring = seg.slice().reverse().concat(ring.slice(1));
          remaining.splice(i, 1);
          extended = true;
          break;
        }
      }
    }
    if (ring.length >= 4) rings.push(ring);
  }
  return rings;
}

function relationToFeature(el: any): any | null {
  // Blindagem geral: cidades com pouco mapeamento no OSM (qualquer lugar do
  // planeta, não só Brasil) podem vir com relações/geometrias incompletas.
  // Nunca deixamos isso explodir e travar o carregamento do mapa — só
  // ignoramos essa relação específica.
  try {
    if (!el.members) return null;
    const tags = el.tags || {};
    const outers = el.members.filter((m: any) => m.role === "outer" && m.geometry?.length);
    const inners = el.members.filter((m: any) => m.role === "inner" && m.geometry?.length);
    if (!outers.length) return null;
    const outerRings = assembleRings(outers.map((m: any, i: number) => ({ id: i, geometry: m.geometry })));
    const innerRings = assembleRings(inners.map((m: any, i: number) => ({ id: i, geometry: m.geometry })));
    if (!outerRings.length) return null;
    const polygons = outerRings.map((o) => [o, ...innerRings.filter(() => false)]);
    const geometry =
      polygons.length === 1
        ? { type: "Polygon", coordinates: polygons[0] }
        : { type: "MultiPolygon", coordinates: polygons };
    return {
      type: "Feature",
      properties: {
        name: tags.name || tags["name:pt"] || tags.official_name || tags["name:en"] || "—",
        name_en: tags["name:en"],
        name_pt: tags["name:pt"],
        name_ar: tags["name:ar"],
        int_name: tags.int_name,
        admin_level: tags.admin_level,
        osm_id: el.id,
        area_id: el.id ? 3600000000 + Number(el.id) : null,
        sigla: tags.short_name || tags.ref || tags["addr:state"] || null,
      },
      geometry,
    };
  } catch (err) {
    console.warn("[MapaCalor] Relação OSM ignorada (geometria malformada):", el?.id, err);
    return null;
  }
}

// Orçamento total de tempo para achar o contorno de UM território (soma de
// todos os níveis administrativos × endpoints × tentativas de fallback).
// Sem isso, uma cidade sem nenhum dado no OSM (comum em lugares pouco
// mapeados, de qualquer país) fazia a busca em cascata por vários minutos —
// sentia como travado mesmo sem ter quebrado de verdade.
const OVERPASS_DEADLINE_MS = 12_000;
const OVERPASS_PER_REQUEST_TIMEOUT_MS = 6_000;

async function overpassQuery(query: string, deadlineAt: number): Promise<any | null> {
  for (const ep of OVERPASS_ENDPOINTS) {
    if (Date.now() >= deadlineAt) return null;
    try {
      const ctrl = new AbortController();
      const remaining = Math.max(1_000, deadlineAt - Date.now());
      const timer = setTimeout(() => ctrl.abort(), Math.min(OVERPASS_PER_REQUEST_TIMEOUT_MS, remaining));
      const res = await fetch(ep, { method: "POST", body: "data=" + encodeURIComponent(query), signal: ctrl.signal });
      clearTimeout(timer);
      if (res.ok) return await res.json();
    } catch {}
  }
  return null;
}

async function fetchAdminSubdivisions(
  bbox: GeoBbox,
  adminLevel: 4 | 6 | 8 | 10,
  cacheKey: string,
  scope?: { countryIso2?: string | null; areaId?: number | null; cityName?: string | null },
): Promise<any | null> {
  if (ovCache[cacheKey]) return ovCache[cacheKey];
  const [s, n, w, e] = bbox;
  const levels: number[] =
    adminLevel === 10
      ? [10, 9, 8, 11, 7]
      : adminLevel === 4
        ? [4, 3, 5]
        : adminLevel === 8
          ? [8, 7, 9, 6]
          : [adminLevel];
  const head = `[out:json][timeout:60][maxsize:1073741824];`;
  const deadlineAt = Date.now() + OVERPASS_DEADLINE_MS;
  for (const lv of levels) {
    if (Date.now() >= deadlineAt) break;
    let areaSelector = "";
    let relationSelector = "";
    if (scope?.cityName && (lv === 10 || lv === 9 || lv === 11 || lv === 8)) {
      const safeName = scope.cityName.replace(/"/g, '\\"');
      areaSelector = `(area["name"="${safeName}"]["boundary"="administrative"]["admin_level"~"^(6|7|8|9)$"];area["name:en"="${safeName}"]["boundary"="administrative"]["admin_level"~"^(6|7|8|9)$"];area["name:pt"="${safeName}"]["boundary"="administrative"]["admin_level"~"^(6|7|8|9)$"];)->.city;`;
      relationSelector = `relation(area.city)["boundary"="administrative"]["admin_level"="${lv}"];`;
    } else if (scope?.areaId) {
      areaSelector = `area(${scope.areaId})->.a;`;
      relationSelector = `relation(area.a)["boundary"="administrative"]["admin_level"="${lv}"];`;
    } else if (scope?.countryIso2) {
      areaSelector = `area["ISO3166-1"="${scope.countryIso2}"]["boundary"="administrative"]->.a;`;
      relationSelector = `relation(area.a)["boundary"="administrative"]["admin_level"="${lv}"];`;
    } else {
      relationSelector = `relation["boundary"="administrative"]["admin_level"="${lv}"](${s},${w},${n},${e});`;
    }
    const q = `${head}${areaSelector}(${relationSelector});out geom;`;
    const data = await overpassQuery(q, deadlineAt);
    let features: any[] = [];
    if (data?.elements?.length) {
      for (const el of data.elements) {
        if (el.type === "relation") {
          const f = relationToFeature(el);
          if (f) features.push(f);
        }
      }
    }
    if (!features.length && Date.now() < deadlineAt) {
      const fallbackQ = `${head}(relation["boundary"="administrative"]["admin_level"="${lv}"](${s},${w},${n},${e}););out geom;`;
      const fb = await overpassQuery(fallbackQ, deadlineAt);
      if (fb?.elements?.length) {
        for (const el of fb.elements) {
          if (el.type === "relation") {
            const f = relationToFeature(el);
            if (f) features.push(f);
          }
        }
      }
    }
    if (features.length) {
      const fc = { type: "FeatureCollection", features };
      ovCache[cacheKey] = fc;
      saveOvCache();
      return fc;
    }
  }
  return null;
}

function getFeatureDisplayName(props: any): string {
  return (
    props?.ADMIN || props?.name || props?.nome || props?.NOME || props?.NAME || props?.NAME_LONG || props?.NM_UF || "—"
  );
}

function getNeighborhoodFeatureName(props: any): string {
  const candidates = [
    props?.name,
    props?.name_pt,
    props?.official_name,
    props?.nome,
    props?.NOME,
    props?.NM_BAIRRO,
    props?.bairro,
    props?.BAIRRO,
    props?.NAME,
    props?.name_en,
    props?.int_name,
    props?.osm_id ? `OSM-${props.osm_id}` : null,
  ];
  return String(candidates.find((v) => typeof v === "string" && v.trim().length > 0) || "—").trim();
}

function isBrazilCountry(country?: string | null): boolean {
  const n = normalize(country || "");
  return n === "brazil" || n === "brasil" || n === "br";
}

function resolveBrazilStateName(value?: string | null, props?: any): string {
  const candidates = [
    value,
    props?.name,
    props?.nome,
    props?.NOME,
    props?.NM_UF,
    props?.name_pt,
    props?.name_en,
    props?.sigla,
    props?.SIGLA,
    props?.UF,
    props?.uf,
    props?.SIGLA_UF,
    props?.ISO3166_2,
    props?.["ISO3166-2"],
    props?.id,
  ].filter((v): v is string => typeof v === "string" && v.trim().length > 0);
  for (const candidate of candidates) {
    const raw = candidate.trim();
    const uf = raw.replace(/^BR[-_\s]?/i, "").toUpperCase();
    if (UF_TO_NAME[uf]) return UF_TO_NAME[uf];
    const byName = NAME_TO_UF[normalize(raw)];
    if (byName) return UF_TO_NAME[byName];
  }
  return value || getFeatureDisplayName(props);
}

function matchesBrazilStateFeature(props: any, state: string): boolean {
  const targetName = resolveBrazilStateName(state);
  const targetUf = NAME_TO_UF[normalize(targetName)];
  const candidateName = resolveBrazilStateName(getFeatureDisplayName(props), props);
  const candidateUf = NAME_TO_UF[normalize(candidateName)];
  return normalize(candidateName) === normalize(targetName) || (!!targetUf && candidateUf === targetUf);
}

function getFeatureScope(props: any): TerritoryScope {
  const countryIso2 =
    props?.["ISO3166-1-Alpha-2"] ||
    props?.iso_a2 ||
    props?.ISO_A2 ||
    countryNameToIso2(props?.["ISO3166-1-Alpha-3"] || props?.iso_a3 || props?.ISO_A3 || props?.ADMIN || props?.name || props?.NAME);
  return {
    countryIso2: countryIso2 || null,
    areaId: props?.area_id || (props?.osm_id ? 3600000000 + Number(props.osm_id) : null),
  };
}

/** Área aproximada (graus²) do contorno externo de um polígono — só para comparar tamanhos. */
function ringArea(ring: number[][]): number {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}

/**
 * Enquadramento de um lugar. Países com territórios longe (França + Guiana Francesa, EUA + Alasca/Havaí) enquadram a parte
 * principal e o que está perto dela — antes o mapa voava para o meio do oceano.
 */
function getFeatureBounds(feature: any): GeoBbox | null {
  try {
    const g = feature?.geometry;
    if (g?.type === "MultiPolygon" && Array.isArray(g.coordinates) && g.coordinates.length > 1) {
      const polys = g.coordinates
        .map((poly: number[][][]) => ({ poly, area: ringArea(poly[0] || []), b: L.geoJSON({ type: "Polygon", coordinates: poly } as any).getBounds() }))
        .sort((x: any, y: any) => y.area - x.area);
      const main = polys[0].b as L.LatLngBounds;
      const near = main.pad(0.12);
      const out = L.latLngBounds(main.getSouthWest(), main.getNorthEast());
      for (const p of polys.slice(1)) if (near.intersects(p.b)) out.extend(p.b);
      return leafletBoundsToBbox(out);
    }
    return leafletBoundsToBbox(L.geoJSON(feature).getBounds());
  } catch {
    return null;
  }
}

/* ---------- Geometry helpers ---------- */

function findCountryFeature(world: any, countryNameOrIso: string): any | null {
  if (!world?.features) return null;
  const target = normalize(countryNameOrIso);
  const targetGeo = COUNTRY_DB_TO_GEO[countryNameOrIso] ? normalize(COUNTRY_DB_TO_GEO[countryNameOrIso]) : null;
  const targetIso3 = countryNameToIso3(countryNameOrIso);
  const targetIso2 = countryNameToIso2(countryNameOrIso);
  return (
    world.features.find((f: any) => {
      const props = f.properties || {};
      const names = [
        props.ADMIN,
        props.name,
        props.NAME,
        props.NAME_LONG,
        props.SOVEREIGNT,
        props["ISO3166-1-Alpha-3"],
        props["ISO3166-1-Alpha-2"],
        props.iso_a3,
        props.iso_a2,
      ]
        .filter(Boolean)
        .map(normalize);
      return (
        (targetGeo && names.includes(targetGeo)) ||
        (targetIso3 && names.includes(normalize(targetIso3))) ||
        (targetIso2 && names.includes(normalize(targetIso2))) ||
        names.includes(target)
      );
    }) || null
  );
}

function buildMaskFeature(territoryFeature: any): any | null {
  if (!territoryFeature?.geometry) return null;
  const geom = territoryFeature.geometry;
  const holes: number[][][] = [];
  if (geom.type === "Polygon") {
    holes.push(geom.coordinates[0]);
  } else if (geom.type === "MultiPolygon") {
    for (const poly of geom.coordinates) holes.push(poly[0]);
  } else return null;
  const worldRing = [
    [-540, -85],
    [540, -85],
    [540, 85],
    [-540, 85],
    [-540, -85],
  ];
  return {
    type: "Feature",
    properties: { __mask: true },
    geometry: { type: "Polygon", coordinates: [worldRing, ...holes] },
  };
}

/* ---------- Types ---------- */

type ViewLevel = "world" | "country" | "state" | "city";
interface HeatEntry {
  region: string;
  votes: number;
}
interface ClubVote {
  club: string;
  votes: number;
}
interface Crumb {
  label: string;
  level: ViewLevel;
  value?: string;
}
interface CityHit {
  city: string;
  state: string;
  country?: string;
  votes: number;
}
interface TerritoryScope {
  countryIso2?: string | null;
  areaId?: number | null;
  cityName?: string | null;
}
interface ClubCompareData {
  name: string;
  info: any;
  totalVotes: number;
  topRegion: { region: string; votes: number } | null;
}

/* ---------- Map controllers ---------- */

/**
 * Câmera do mapa: a ÚNICA peça que move o mapa ao trocar de nível (mundo → país → estado → cidade e a volta).
 * 1) solta a trava da região anterior (senão o voo fica preso nela e dá zooms sem sentido);
 * 2) voa suave até o lugar novo (só quando o lugar muda de verdade; destinos em sequência viram um voo só);
 * 3) quando o voo chega, trava o arraste na região com folga de 2 níveis de zoom para afastar.
 */
function FlyController({
  center,
  zoom,
  bbox,
  lockBounds,
}: {
  center: [number, number];
  zoom: number;
  bbox?: GeoBbox | null;
  lockBounds?: boolean;
}) {
  const map = useMap();
  const lastKey = useRef<string>("");
  const key = bbox ? `b:${bbox.map((v) => v.toFixed(3)).join(",")}:${lockBounds ? 1 : 0}` : `c:${center[0].toFixed(2)},${center[1].toFixed(2)},${zoom}`;
  useEffect(() => {
    if (key === lastKey.current) return;
    const first = lastKey.current === "";
    lastKey.current = key;
    const target = bbox ? L.latLngBounds([bbox[0], bbox[2]], [bbox[1], bbox[3]]) : null;
    const onEnd = () => {
      if (!target || !lockBounds) return;
      // só trava quando o mapa chegou mesmo ao lugar (um voo interrompido no meio não pode puxar o zoom no lugar errado)
      const arrived = map.getBounds().contains(target.getCenter()) && map.getZoom() >= map.getBoundsZoom(target) - 1.5;
      if (!arrived) return;
      map.off("moveend", onEnd);
      map.setMinZoom(Math.max(2, Math.min(map.getZoom(), map.getBoundsZoom(target)) - 2));
      map.setMaxBounds(target.pad(0.8));
      map.options.maxBoundsViscosity = 0.8;
    };
    const fly = () => {
      // 1) solta a trava da região anterior
      map.setMaxBounds(undefined as any);
      map.setMinZoom(2);
      map.stop();
      map.on("moveend", onEnd);
      // 2) voa até o lugar novo
      if (target) {
        const maxZ = Math.min(Math.max(zoom, map.getBoundsZoom(target, false, L.point(24, 24))), 14);
        if (first) map.fitBounds(target, { padding: [24, 24], maxZoom: maxZ, animate: false });
        else map.flyToBounds(target, { padding: [24, 24], maxZoom: maxZ, duration: 0.9, easeLinearity: 0.35 });
      } else if (first) map.setView(center, zoom, { animate: false });
      else map.flyTo(center, zoom, { duration: 0.9, easeLinearity: 0.35 });
    };
    const timer = first ? null : window.setTimeout(fly, 180);
    if (first) fly();
    return () => {
      if (timer) window.clearTimeout(timer);
      map.off("moveend", onEnd);
    };
  }, [key, map]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** Centro do mapa-múndi: no celular (tela estreita) puxa para as Américas, para o Brasil não ficar cortado na borda. */
function worldCenter(): [number, number] {
  return typeof window !== "undefined" && window.innerWidth < 1024 ? [0, -38] : [10, 0];
}

/** Guarda o mapa do Leaflet para os botões + e − (que ficam fora do mapa, no design novo). */
function MapGrab({ mapRef }: { mapRef: React.MutableRefObject<L.Map | null> }) {
  const map = useMap();
  useEffect(() => {
    mapRef.current = map;
    // só no ambiente local (npm run dev): deixa o QA medir os movimentos da câmera pelo console
    if (import.meta.env.DEV) (window as any).__hcMap = map;
  }, [map, mapRef]);
  return null;
}

/**
 * Gestos "cooperativos" (como o Google Maps), para o mapa não prender a rolagem da página:
 *  - celular/tablet (toque): 1 dedo ROLA A PÁGINA; 2 dedos movem e aproximam o mapa. Tentou mover com 1 dedo → aviso.
 *    (sem arrastar de 1 dedo, o Leaflet deixa "touch-action: pan-x pan-y" no mapa: o navegador rola a página sozinho)
 *  - computador: a rodinha rola a página; Ctrl/⌘ + rodinha aproxima o mapa. Rodinha sem Ctrl → aviso.
 * Tocar num estado/cidade e os botões + e − continuam iguais.
 */
export const isCoarsePointer = () =>
  typeof window !== "undefined" && !!window.matchMedia?.("(pointer: coarse)").matches;

function MapGestures({ onHint }: { onHint: (kind: "touch" | "wheel") => void }) {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const coarse = isCoarsePointer();
    if (coarse) map.dragging.disable();
    map.scrollWheelZoom.disable();

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) onHint("touch");
    };
    // Ctrl/⌘ + rodinha (e a "pinça" do touchpad, que chega como Ctrl + rodinha): aproxima no ponto do mouse,
    // 1 nível por vez, e impede o zoom da página inteira. Sem Ctrl: a página rola e aparece o aviso.
    let acc = 0;
    const onWheel = (e: WheelEvent) => {
      if (!(e.ctrlKey || e.metaKey)) return onHint("wheel");
      e.preventDefault();
      acc += e.deltaY;
      if (Math.abs(acc) < 60) return;
      const step = acc > 0 ? -1 : 1;
      acc = 0;
      map.setZoomAround(map.mouseEventToContainerPoint(e as unknown as MouseEvent), map.getZoom() + step);
    };
    el.addEventListener("touchmove", onTouchMove, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      el.removeEventListener("touchmove", onTouchMove);
      el.removeEventListener("wheel", onWheel);
    };
  }, [map, onHint]);
  return null;
}

function ResizeFix() {
  const map = useMap();
  useEffect(() => {
    setTimeout(() => map.invalidateSize(), 200);
  }, [map]);
  return null;
}

function FitToGeoJson({ data, deps }: { data: any | null; deps: any[] }) {
  const map = useMap();
  useEffect(() => {
    if (!data?.features?.length) return;
    try {
      const layer = L.geoJSON(data);
      const bounds = layer.getBounds();
      if (bounds.isValid()) {
        map.fitBounds(bounds, { padding: [20, 20], maxZoom: 14, animate: true });
      }
    } catch {}
  }, deps);
  return null;
}

/* ---------- Component principal ---------- */

const MapaCalor = () => {
  const navigate = useNavigate();
  const { t } = useTranslationApp();
  const { user, signOut, simActive, profile: simProfile, refreshProfile } = useUser();
  // Clube "em exibição" compartilhado com Dashboard e Ranking. Pesquisar um
  // clube aqui (ou em outra página) reflete em todas, até o torcedor voltar
  // pro próprio time do coração. "Mapa Geral" continua sendo uma opção só
  // desta página (não existe um "geral" equivalente nas outras telas).
  const {
    heartClubName,
    viewedClubName: sharedViewedClubName,
    setViewedClubName: setSharedViewedClubName,
    resetToHeart,
    ready: viewedClubReady,
  } = useViewedClub();
  const [activeClubName, setActiveClubName] = useState("");
  // Diferencia "ainda não sei o clube" (não busca nada ainda) de "usuário
  // clicou em Mapa Geral de propósito" — os dois deixam activeClubName vazio,
  // mas só o segundo deve realmente disparar a busca agregada de todo mundo.
  // Visual novo: o Mapa ABRE no mundo inteiro (todos os clubes, colorido pelos votos) — por isso começa "geral".
  const [explicitGeneral, setExplicitGeneral] = useState(true);
  // Tela "Quem manda no mundo?" (o time mais votado de cada lugar) no lugar do mapa de calor.
  const [bossMode, setBossMode] = useState(false);
  // Torcedor escolheu um clube NESTA página (chip ❤️, busca ou escudo do "Quem manda")
  const pickedHereRef = useRef(false);

  // Sincroniza com o clube compartilhado quando ele muda em OUTRA página (ex.: pesquisou outro time no Painel) — mas não
  // sobrescreve o "Mapa Geral" (""): quem só está vendo o próprio time do coração continua vendo o mundo inteiro; o chip ❤️ leva ao time.
  useEffect(() => {
    if (!sharedViewedClubName) return;
    if (sharedViewedClubName === heartClubName && !pickedHereRef.current) return;
    setActiveClubName(sharedViewedClubName);
    setExplicitGeneral(false);
  }, [sharedViewedClubName, heartClubName]);
  const [activeClubInfo, setActiveClubInfo] = useState<any>(null);
  const [viewMode, setViewMode] = useState<ViewLevel>("world");
  const [activeCountry, setActiveCountry] = useState<string | null>(null);
  const [activeState, setActiveState] = useState<string | null>(null);
  const [activeCity, setActiveCity] = useState<string | null>(null);
  const [countryScope, setCountryScope] = useState<TerritoryScope>({});
  const [stateScope, setStateScope] = useState<TerritoryScope>({});
  const [cityScope, setCityScope] = useState<TerritoryScope>({});
  const [breadcrumbs, setBreadcrumbs] = useState<Crumb[]>([{ label: "Mundo", level: "world" }]);
  const [mapCenter, setMapCenter] = useState<[number, number]>(worldCenter());
  const [mapZoom, setMapZoom] = useState<number>(2);
  const [mapBbox, setMapBbox] = useState<GeoBbox | null>(null);
  const [heatData, setHeatData] = useState<HeatEntry[]>([]);
  const [compareHeatData, setCompareHeatData] = useState<HeatEntry[]>([]);
  const [cityClubs, setCityClubs] = useState<ClubVote[]>([]);
  const [clubLogos, setClubLogos] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [currentGeo, setCurrentGeo] = useState<any | null>(null);
  const [parentFeature, setParentFeature] = useState<any | null>(null);
  const [geoLoading, setGeoLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [searchResults, setSearchResults] = useState<ClubSearchResult[]>([]);
  const [citySearchQuery, setCitySearchQuery] = useState("");
  const [shareOpen, setShareOpen] = useState(false);
  const [citySearchResults, setCitySearchResults] = useState<CityHit[]>([]);
  const [citySearchLoading, setCitySearchLoading] = useState(false);
  const citySearchDebounce = useRef<ReturnType<typeof setTimeout>>();
  const [compareClubName, setCompareClubName] = useState<string | null>(null);
  const [compareData, setCompareData] = useState<ClubCompareData | null>(null);
  const [heartCompareData, setHeartCompareData] = useState<ClubCompareData | null>(null);
  const [addressOpen, setAddressOpen] = useState(false);
  const [addressChecked, setAddressChecked] = useState(false);
  const [addressConfirmed, setAddressConfirmed] = useState(false);
  const [addressReloadKey, setAddressReloadKey] = useState(0);

  // ── Pedido do bairro "em outra ocasião" (opcional): a partir da 2ª visita ao Mapa, para quem confirmou só a cidade.
  // "Agora não" volta depois de 7 dias e para de vez depois de 3 recusas. Quem informou o bairro nunca mais vê.
  const [bairroOpen, setBairroOpen] = useState(false);
  const bairroCheckedRef = useRef(false);
  useEffect(() => {
    const p: any = simProfile;
    if (bairroCheckedRef.current || !user || !p) return;
    if (!p.address_confirmed || !p.cidade) return;
    bairroCheckedRef.current = true;
    if (p.bairro && String(p.bairro).trim()) return;
    try {
      const visitsKey = `hc_map_visits_${user.id}`;
      const dismissKey = `hc_bairro_dismiss_${user.id}`;
      const visits = Number(localStorage.getItem(visitsKey) || 0) + 1;
      localStorage.setItem(visitsKey, String(visits));
      const dismiss = JSON.parse(localStorage.getItem(dismissKey) || '{"count":0,"at":0}');
      const waited = !dismiss.at || Date.now() - dismiss.at >= 7 * 24 * 60 * 60 * 1000;
      if ((simActive || visits >= 2) && dismiss.count < 3 && waited) setBairroOpen(true);
    } catch {
      /* sem armazenamento: não pergunta */
    }
  }, [user, simProfile, simActive]);
  const dismissBairro = () => {
    setBairroOpen(false);
    recordBairroDismiss();
  };
  // Registra um "agora não" (também usado quando o torcedor pula o bairro ao confirmar a cidade).
  const recordBairroDismiss = () => {
    if (!user) return;
    try {
      const key = `hc_bairro_dismiss_${user.id}`;
      const cur = JSON.parse(localStorage.getItem(key) || '{"count":0,"at":0}');
      localStorage.setItem(key, JSON.stringify({ count: (cur.count || 0) + 1, at: Date.now() }));
    } catch {
      /* ignora */
    }
  };
  // Chavinha "Território" (Admin): liga o card explicativo antes do modal e o bairro opcional.

  const [showWhyMap, setShowWhyMap] = useState(() => {
    try {
      return !localStorage.getItem("heartclub_why_map_dismissed");
    } catch {
      return true;
    }
  });
  const dismissWhyMap = () => {
    setShowWhyMap(false);
    try {
      localStorage.setItem("heartclub_why_map_dismissed", "1");
    } catch {}
  };

  useEffect(() => {
    const load = async () => {
      if (!user) return;
      const { data } = await supabase
        .from("votos")
        .select("clube_nome, bairro, cep, cidade, estado")
        .eq("user_id", user.id)
        .eq("is_original_vote", true)
        .maybeSingle();
      // Nome do time do coração agora vem do ViewedClubContext (compartilhado).
      // [VISÃO GERAL]: por padrão o mapa mostra TODOS os clubes votantes.
      // O torcedor clica no card do coração ou pesquisa um clube para filtrar.
      // setActiveClubName fica "" → RPC agrega todos os clubes.
      setActiveClubInfo(null);
      const { data: profileData } = await supabase
        .from("profiles")
        .select("cep, cidade, estado, bairro, latitude, longitude, address_confirmed")
        .eq("id", user.id)
        .maybeSingle();
      const addressConfirmed = simActive ? !!(simProfile as any)?.address_confirmed : !!profileData?.address_confirmed;
      // [SYNC PROFILE → VOTO ORIGINAL]
      // Garantir que o voto sagrado herda os dados de território confirmados no profile.
      // Sem isso, o heatmap (que lê de votos) não pinta país/estado/cidade/bairro do torcedor.
      const updates: Record<string, any> = {};
      const isEmpty = (v: any) => !v || !String(v).trim();
      if (isEmpty(data?.cidade) && profileData?.cidade) updates.cidade = profileData.cidade;
      if (isEmpty(data?.estado) && profileData?.estado) updates.estado = profileData.estado;
      if (isEmpty(data?.bairro) && profileData?.bairro) updates.bairro = profileData.bairro;
      if (isEmpty(data?.cep) && profileData?.cep) updates.cep = profileData.cep;
      if (profileData?.latitude != null) {
        updates.latitude = profileData.latitude;
        updates.voto_lat = profileData.latitude;
      }
      if (profileData?.longitude != null) {
        updates.longitude = profileData.longitude;
        updates.voto_lng = profileData.longitude;
      }
      // Fallback CEP → bairro via ViaCEP, mantido como último recurso.
      if (isEmpty(updates.bairro) && isEmpty(data?.bairro)) {
        const cepRaw = (data?.cep || profileData?.cep || updates.cep || "").toString().replace(/\D/g, "");
        if (cepRaw.length === 8) {
          try {
            const r = await fetch(`https://viacep.com.br/ws/${cepRaw}/json/`);
            const j = await r.json();
            if (j?.bairro && String(j.bairro).trim()) {
              updates.bairro = String(j.bairro).trim();
              if (isEmpty(updates.cidade) && isEmpty(data?.cidade) && j.localidade) updates.cidade = j.localidade;
              if (isEmpty(updates.estado) && isEmpty(data?.estado) && j.uf) updates.estado = j.uf;
            }
          } catch (e) {}
        }
      }
      if (Object.keys(updates).length > 0) {
        await supabase.from("votos").update(updates).eq("user_id", user.id).eq("is_original_vote", true);
      }
      // [PORTARIA]: address_confirmed é a única chave de liberação do território.
      // [MASTER TEST]: ?force_onboarding=1 reabre o modal mesmo já confirmado,
      // sem alterar address_confirmed real no perfil.
      const forceOnboarding =
        new URLSearchParams(window.location.search).get("force_onboarding") === "1";
      setAddressConfirmed(addressConfirmed);
      if (!addressConfirmed || forceOnboarding) {
        setAddressOpen(true);
      }
      setAddressChecked(true);
    };
    load();
  }, [user, addressReloadKey]);

  useEffect(() => {
    // activeClubName === "" → busca TODOS os clubes (visão geral).
    const fetchOne = async (clubName: string): Promise<HeatEntry[]> => {
      if (viewMode === "city" && activeCity) {
        const { data, error } = await supabase.rpc("get_heatmap_neighborhoods", {
          p_club_name: clubName,
          p_city: activeCity,
        });
        if (error || !data) return [];
        return (data as any[]).map((r) => ({
          region: r.region ?? r.bairro ?? r.neighborhood ?? r.name ?? "—",
          votes: Number(r.votes ?? r.total ?? r.count ?? 0),
        }));
      }
      let level: string = viewMode;
      let filter: string | null = null;
      if (viewMode === "world") level = "country";
      else if (viewMode === "country") {
        level = "state";
        filter = activeCountry;
      } else if (viewMode === "state") {
        level = "city";
        filter = activeState;
      }
      const { data, error } = await supabase.rpc("get_heatmap_data", {
        p_club_name: clubName,
        p_level: level,
        p_filter_value: filter,
      });
      if (error || !data) return [];
      return data as unknown as HeatEntry[];
    };
    // resposta de um nível antigo (ex.: os números do estado chegando depois que já se desceu para a cidade) é descartada
    let stale = false;
    const fetchHeat = async () => {
      setLoading(true);
      const [primary, compare] = await Promise.all([
        fetchOne(activeClubName),
        compareClubName ? fetchOne(compareClubName) : Promise.resolve([] as HeatEntry[]),
      ]);
      if (stale) return;
      setHeatData(primary);
      setCompareHeatData(compare);
      setLoading(false);
    };
    // Sem clube definido ainda e o torcedor não escolheu "Mapa Geral" de
    // propósito → provavelmente é só o clube compartilhado (do coração ou
    // pesquisado em outra página) ainda carregando. Espera resolver em vez
    // de já buscar o agregado de todo mundo, que apareceria por um instante
    // (ou ficaria preso lá, se a resolução demorar) como se fosse o padrão.
    if (!activeClubName && !explicitGeneral && !viewedClubReady) {
      setLoading(true);
      return;
    }
    fetchHeat();
    return () => {
      stale = true;
    };
  }, [activeClubName, compareClubName, viewMode, activeCountry, activeState, activeCity, explicitGeneral, viewedClubReady]);

  const totalVotes = useMemo(() => heatData.reduce((s, e) => s + Number(e.votes), 0), [heatData]);
  // Visual novo: o torcedor vê PERCENTUAL, não quantidade, até o censo passar de 10.000 votos (admin/master sempre veem tudo)
  const showNumbers = useVoteNumbers();
  const fmtV = useCallback((n: number, total: number) => (showNumbers ? fmt(n) : percentText(Number(n), total) ?? "—"), [showNumbers]);

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      setGeoLoading(true);
      let geo: any = null;
      let parent: any = null;
      // Blindagem: qualquer falha ao buscar/montar o contorno geográfico (comum em
      // cidades com pouco mapeamento no OSM, de qualquer país) não pode deixar o
      // spinner "CARREGANDO TERRITÓRIO..." girando pra sempre — cai pra "sem
      // contorno" e o mapa segue funcionando normalmente.
      try {
      if (viewMode === "world") {
        geo = await fetchGeo(GEO_URLS.worldGeo);
        parent = null;
      } else if (viewMode === "country" && activeCountry) {
        const world = await fetchGeo(GEO_URLS.worldGeo);
        parent = findCountryFeature(world, activeCountry);
        if (activeCountry === "Brazil" || activeCountry === "BR") {
          geo = await fetchGeo(GEO_URLS.brStates);
        } else if (mapBbox) {
          geo = await fetchAdminSubdivisions(mapBbox, 4, `states:${normalize(activeCountry)}`, countryScope);
        }
      } else if (viewMode === "state" && activeState) {
        const normalizedState = isBrazilCountry(activeCountry) ? resolveBrazilStateName(activeState) : activeState;
        const uf = NAME_TO_UF[normalize(normalizedState)];
        if (uf && isBrazilCountry(activeCountry)) {
          const brStates = await fetchGeo(GEO_URLS.brStates);
          parent =
            brStates?.features?.find((f: any) => matchesBrazilStateFeature(f.properties, normalizedState)) || null;
          geo = await fetchGeo(GEO_URLS.brMunicipios(uf));
        } else if (mapBbox) {
          const stateFc = await fetchAdminSubdivisions(
            mapBbox || [-90, 90, -180, 180],
            4,
            `state-parent:${normalize(activeCountry || "")}:${normalize(activeState)}`,
            countryScope,
          );
          parent =
            stateFc?.features?.find((f: any) => {
              const names = [f.properties?.name, f.properties?.name_en, f.properties?.name_pt]
                .filter(Boolean)
                .map(normalize);
              return names.includes(normalize(activeState));
            }) || null;
          geo = await fetchAdminSubdivisions(
            mapBbox,
            8,
            `cities:${normalize(activeCountry || "")}:${normalize(activeState)}`,
            stateScope,
          );
        }
      } else if (viewMode === "city" && mapBbox) {
        const cityFc = await fetchAdminSubdivisions(
          mapBbox,
          8,
          `city-parent:${normalize(activeCountry || "")}:${normalize(activeState || "")}:${normalize(activeCity || "")}`,
          stateScope,
        );
        parent =
          cityFc?.features?.find((f: any) => {
            const names = [f.properties?.name, f.properties?.name_en, f.properties?.name_pt]
              .filter(Boolean)
              .map(normalize);
            return names.includes(normalize(activeCity || ""));
          }) ||
          cityFc?.features?.[0] ||
          null;
        geo = hasPreciseOverride(activeCity, activeState, activeCountry)
          ? await fetchOfficialGoianiaNeighborhoodGeoJson()
          : await fetchAdminSubdivisions(
              mapBbox,
              10,
              `bairros:${normalize(`${activeCountry}:${activeState}:${activeCity}`)}`,
              { ...cityScope, cityName: activeCity || null },
            );
      }
      } catch (err) {
        console.warn("[MapaCalor] Falha ao carregar contorno do território, seguindo sem ele:", err);
        geo = null;
        parent = null;
      } finally {
        if (!cancelled) {
          setCurrentGeo(geo);
          setParentFeature(parent);
          setGeoLoading(false);
        }
      }
    };
    run();
    return () => {
      cancelled = true;
    };
  }, [viewMode, activeCountry, activeState, activeCity, mapBbox, countryScope, stateScope, cityScope]);

  const isolatedGeo = useMemo(() => currentGeo, [currentGeo]);

  useEffect(() => {
    if (viewMode !== "city" || !activeCity || !isolatedGeo?.features?.length) return;
    const rows = isolatedGeo.features
      .map((feature: any) => ({
        country: activeCountry || "Brazil",
        state: activeState || null,
        city: activeCity,
        neighborhood: getNeighborhoodFeatureName(feature?.properties),
        osm_id: feature?.properties?.osm_id ? Number(feature.properties.osm_id) : null,
      }))
      .filter((row: any) => row.neighborhood && row.neighborhood !== "—");
    if (!rows.length) return;
    supabase
      .from("geo_neighborhood_cache")
      .upsert(rows, { onConflict: "country,state,city,neighborhood", ignoreDuplicates: false });
  }, [viewMode, activeCountry, activeState, activeCity, isolatedGeo]);

  const maskFeature = useMemo(
    () => (viewMode === "world" || !parentFeature ? null : buildMaskFeature(parentFeature)),
    [parentFeature, viewMode],
  );

  useEffect(() => {
    if (viewMode !== "city" || !activeCity) {
      setCityClubs([]);
      return;
    }
    const run = async () => {
      const { data } = await supabase.rpc("get_top_clubs_by_region", {
        p_level: "city",
        p_value: activeCity,
        p_limit: 10,
      });
      if (data && !stale) setCityClubs(data as unknown as ClubVote[]);
    };
    let stale = false;
    run();
    return () => {
      stale = true;
    };
  }, [viewMode, activeCity]);

  useEffect(() => {
    const names = Array.from(new Set(cityClubs.map((c) => c.club).filter(Boolean)));
    const missing = names.filter((n) => !clubLogos[n]);
    if (!missing.length) return;
    (async () => {
      const { data } = await supabase.from("clubes_cache").select("nome, escudo_url").in("nome", missing);
      if (!data?.length) return;
      setClubLogos((prev) => {
        const next = { ...prev };
        for (const row of data) {
          if (row?.nome && row?.escudo_url) next[row.nome] = row.escudo_url;
        }
        return next;
      });
    })();
  }, [cityClubs, clubLogos]);

  const combinedHeatData = useMemo(() => {
    if (!compareClubName || !compareHeatData.length) return heatData;
    const map = new Map<string, number>();
    const display = new Map<string, string>();
    for (const e of [...heatData, ...compareHeatData]) {
      const key = normalize(e.region);
      map.set(key, (map.get(key) || 0) + Number(e.votes));
      if (!display.has(key)) display.set(key, e.region);
    }
    return Array.from(map.entries()).map(([k, votes]) => ({ region: display.get(k) || k, votes }));
  }, [heatData, compareHeatData, compareClubName]);

  const votesByRegion = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of combinedHeatData) {
      for (const key of heatLookupKeys(e.region, viewMode)) map.set(key, (map.get(key) || 0) + Number(e.votes));
    }
    return map;
  }, [combinedHeatData, viewMode]);

  // [GUERRA DE CORES]: contadores separados Coração vs Invasor por região
  const heartVotesByRegion = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of heatData) {
      for (const key of heatLookupKeys(e.region, viewMode)) map.set(key, (map.get(key) || 0) + Number(e.votes));
    }
    return map;
  }, [heatData, viewMode]);

  const invaderVotesByRegion = useMemo(() => {
    const map = new Map<string, number>();
    for (const e of compareHeatData) {
      for (const key of heatLookupKeys(e.region, viewMode)) map.set(key, (map.get(key) || 0) + Number(e.votes));
    }
    return map;
  }, [compareHeatData, viewMode]);

  const regionNameByKey = useMemo(() => {
    const map = new Map<string, string>();
    for (const e of combinedHeatData) {
      for (const key of heatLookupKeys(e.region, viewMode)) map.set(key, e.region);
    }
    return map;
  }, [combinedHeatData, viewMode]);

  const maxVotes = useMemo(
    () => combinedHeatData.reduce((m, e) => Math.max(m, Number(e.votes)), 0),
    [combinedHeatData],
  );

  const maxHeartVotes = useMemo(
    () => heatData.reduce((m, e) => Math.max(m, Number(e.votes)), 0),
    [heatData],
  );

  const maxInvaderVotes = useMemo(
    () => compareHeatData.reduce((m, e) => Math.max(m, Number(e.votes)), 0),
    [compareHeatData],
  );

  /** * [MODULO 4: RENDERIZAÇÃO E LOOKUP CORRIGIDO]
   * Ajustado para resolver o problema de Tooltips vazios em Estados/Cidades.
   */
  const lookupVotesForFeature = useCallback(
    (props: any): { name: string; votes: number; heartVotes: number; invaderVotes: number } => {
      const empty = { name: "—", votes: 0, heartVotes: 0, invaderVotes: 0 };
      if (!props) return empty;

      const candidates: string[] = [];
      let display = "—";

      if (viewMode === "city") {
        display = getNeighborhoodFeatureName(props);
        candidates.push(display);
      } else {
        const propNames = [
          "ADMIN",
          "name",
          "name_en",
          "name_pt",
          "official_name",
          "NAME",
          "NAME_LONG",
          "NOME",
          "NM_MUN",
          "NM_UF",
          "ISO3166-1-Alpha-3",
          "ISO3166-1-Alpha-2",
        ];
        propNames.forEach((p) => { if (props[p]) candidates.push(props[p]); });
        const propUfs = ["sigla", "sigla_uf", "UF", "uf", "ISO_A2", "iso_a2", "ISO_A3", "iso_a3", "ISO3166_2"];
        propUfs.forEach((p) => { if (props[p]) candidates.push(props[p]); });
        display = candidates[0] || "—";
      }

      // Procura match em qualquer chave normalizada
      for (const c of candidates) {
        const keys = heatLookupKeys(c, viewMode);
        const dbName = COUNTRY_GEO_TO_DB[c];
        if (dbName) for (const k of heatLookupKeys(dbName, viewMode)) keys.push(k);
        for (const key of keys) {
          if (votesByRegion.has(key) || heartVotesByRegion.has(key) || invaderVotesByRegion.has(key)) {
            const heartVotes = heartVotesByRegion.get(key) || 0;
            const invaderVotes = invaderVotesByRegion.get(key) || 0;
            const total = votesByRegion.get(key) ?? heartVotes + invaderVotes;
            return {
              name: regionNameByKey.get(key) || display,
              votes: total,
              heartVotes,
              invaderVotes,
            };
          }
        }
      }
      return { name: display, votes: 0, heartVotes: 0, invaderVotes: 0 };
    },
    [votesByRegion, heartVotesByRegion, invaderVotesByRegion, regionNameByKey, viewMode],
  );

  const ranking = useMemo(
    () => [...heatData].sort((a, b) => Number(b.votes) - Number(a.votes)).slice(0, 15),
    [heatData],
  );

  // Cada ida a um lugar ganha um número; respostas atrasadas (busca do contorno na internet) de uma ida antiga são ignoradas,
  // senão o mapa já em Goiás era puxado de volta para o Brasil quando a resposta do país chegava.
  const navSeq = useRef(0);
  const goWorld = useCallback(() => {
    navSeq.current++;
    setCurrentGeo(null);
    setParentFeature(null);
    setViewMode("world");
    setActiveCountry(null);
    setActiveState(null);
    setActiveCity(null);
    setCountryScope({});
    setStateScope({});
    setCityScope({});
    setBreadcrumbs([{ label: "Mundo", level: "world" }]);
    setMapCenter(worldCenter());
    setMapZoom(2);
    setMapBbox(null);
  }, []);

  const goCountry = useCallback(
    async (country: string, bboxOverride?: GeoBbox | null, scopeOverride?: TerritoryScope) => {
      const seq = ++navSeq.current;
      setCurrentGeo(null);
      setParentFeature(null);
      const enrichedScope = {
        ...(scopeOverride || {}),
        countryIso2: scopeOverride?.countryIso2 || countryIso2FromName(country),
      };
      const resolvedCountry = isBrazilCountry(country) ? "Brazil" : country;
      setViewMode("country");
      setActiveCountry(resolvedCountry);
      setActiveState(null);
      setActiveCity(null);
      setCountryScope(enrichedScope);
      setStateScope({});
      setCityScope({});
      setBreadcrumbs([
        { label: "Mundo", level: "world" },
        { label: resolvedCountry, level: "country", value: resolvedCountry },
      ]);
      if (bboxOverride) {
        setMapBbox(bboxOverride);
        setMapCenter(bboxCenter(bboxOverride));
        setMapZoom(5);
        return;
      }
      const q = COUNTRY_DB_TO_GEO[resolvedCountry] || resolvedCountry;
      const r = await geocodeBounds(q);
      if (seq !== navSeq.current) return;
      if (r) {
        setMapCenter(r.center);
        setMapZoom(5);
        setMapBbox(r.bbox || null);
      }
    },
    [],
  );

  // (03/12/2026) O Mapa agora abre SEMPRE no mundo inteiro, e o time escolhido também aparece primeiro no mundo todo; o torcedor desce
  // por país → estado → cidade → bairro. Por isso a abertura automática "direto no país do time" foi desligada (decisão do Beto).

  // Escolher um time pelo escudo da tela "Quem manda no mundo?": volta para o mapa de calor daquele time.
  const pickClubFromBoss = (club: string) => {
    setBossMode(false);
    pickedHereRef.current = true;
    setActiveClubName(club);
    setExplicitGeneral(false);
    setActiveClubInfo(CLUBS_DATA.find((c) => c.nome === club) || null);
    setCompareClubName(null);
    setCompareData(null);
    setSharedViewedClubName(club);
    goWorld();
  };

  const goState = useCallback(
    async (state: string, bboxOverride?: GeoBbox | null, scopeOverride?: TerritoryScope) => {
      const seq = ++navSeq.current;
      setCurrentGeo(null);
      setParentFeature(null);
      const resolvedState = isBrazilCountry(activeCountry) ? resolveBrazilStateName(state) : state;
      const uf = NAME_TO_UF[normalize(resolvedState)];
      setViewMode("state");
      setActiveState(resolvedState);
      setActiveCity(null);
      setStateScope(scopeOverride || {});
      setCityScope({});
      setBreadcrumbs((prev) => [
        ...prev.filter((b) => b.level === "world" || b.level === "country"),
        { label: resolvedState, level: "state", value: resolvedState },
      ]);
      if (uf && isBrazilCountry(activeCountry)) {
        const brStates = await fetchGeo(GEO_URLS.brStates);
        if (seq !== navSeq.current) return;
        const stateFeature = brStates?.features?.find((f: any) =>
          matchesBrazilStateFeature(f.properties, resolvedState),
        );
        const stateBbox = stateFeature ? getFeatureBounds(stateFeature) : bboxOverride;
        if (stateBbox) {
          setMapBbox(stateBbox);
          setMapCenter(bboxCenter(stateBbox));
          setMapZoom(7);
          return;
        }
      }
      if (bboxOverride) {
        setMapBbox(bboxOverride);
        setMapCenter(bboxCenter(bboxOverride));
        setMapZoom(7);
        return;
      }
      const country = COUNTRY_DB_TO_GEO[activeCountry || "Brazil"] || activeCountry || "Brasil";
      const r = await geocodeBounds(`${resolvedState}, ${country}`);
      if (seq !== navSeq.current) return;
      if (r) {
        setMapCenter(r.center);
        setMapZoom(7);
        setMapBbox(r.bbox || null);
      }
    },
    [activeCountry],
  );

  const goCity = useCallback(
    async (city: string, stateOverride?: string, bboxOverride?: GeoBbox | null, scopeOverride?: TerritoryScope) => {
      const seq = ++navSeq.current;
      setCurrentGeo(null);
      setParentFeature(null);
      setViewMode("city");
      setActiveCity(city);
      setCityScope(scopeOverride || {});
      if (stateOverride) setActiveState(stateOverride);
      setBreadcrumbs((prev) => [
        ...prev.filter((b) => b.level !== "city"),
        { label: city, level: "city", value: city },
      ]);
      if (bboxOverride) {
        setMapBbox(bboxOverride);
        setMapCenter(bboxCenter(bboxOverride));
        setMapZoom(12);
        return;
      }
      const st = stateOverride || activeState || "";
      const country = COUNTRY_DB_TO_GEO[activeCountry || "Brazil"] || activeCountry || "Brasil";
      const r = await geocodeBounds(`${city}, ${st}, ${country}`);
      if (seq !== navSeq.current) return;
      if (r) {
        setMapCenter(r.center);
        setMapZoom(13);
        setMapBbox(r.bbox || null);
      }
    },
    [activeCountry, activeState],
  );

  const handleCrumb = (c: Crumb) => {
    if (c.level === "world") goWorld();
    else if (c.level === "country" && c.value) goCountry(c.value);
    else if (c.level === "state" && c.value) goState(c.value);
  };

  const handleSearch = async (val: string) => {
    setSearchQuery(val);
    if (val.length > 1) setSearchResults(await searchClubsLocal(val, 6));
    else setSearchResults([]);
  };

  const selectClub = (club: ClubSearchResult) => {
    // [FILTRO POR CLUBE PESQUISADO]
    // Qualquer clube buscado vira o filtro ativo do mapa (mostra só os votos
    // daquele clube em todo o mundo). Compare/coração permanecem disponíveis
    // pelos botões "Mapa Geral" e "❤️ <meu clube>" acima.
    setSearchQuery("");
    setSearchResults([]);
    if (club.name === activeClubName) return;
    pickedHereRef.current = true;
    setActiveClubName(club.name);
    setExplicitGeneral(false);
    setSharedViewedClubName(club.name, club.api_id);
    setActiveClubInfo(CLUBS_DATA.find((c) => c.nome === club.name) || null);
    setCompareClubName(null);
    setCompareData(null);
    goWorld();
  };

  const handleCitySearch = (val: string) => {
    setCitySearchQuery(val);
    if (citySearchDebounce.current) clearTimeout(citySearchDebounce.current);
    if (val.length < 2 || !activeClubName) {
      setCitySearchResults([]);
      setCitySearchLoading(false);
      return;
    }
    setCitySearchLoading(true);
    citySearchDebounce.current = setTimeout(async () => {
      const { data } = await supabase.rpc("search_club_city_votes", {
        p_club_name: activeClubName,
        p_city_query: val,
        p_limit: 15,
      });
      setCitySearchResults(data as unknown as CityHit[]);
      setCitySearchLoading(false);
    }, 300);
  };

  const openCityResultTerritory = useCallback(
    async (hit: CityHit) => {
      setCitySearchQuery("");
      setCitySearchResults([]);
      const place = await geocodePlace([hit.city, hit.state, hit.country].filter(Boolean).join(", "));
      const country = hit.country || place?.country || activeCountry;
      if (country) {
        const countryPlace = await geocodePlace(country);
        const scope = { countryIso2: place?.countryCode || countryPlace?.countryCode || countryIso2FromName(country) };
        await goCountry(country, countryPlace?.bbox || null, scope);
        return;
      }
      await goCity(hit.city, hit.state);
    },
    [activeCountry, goCountry, goCity],
  );

  useEffect(() => {
    const run = async (clubName: string, setter: (d: ClubCompareData) => void) => {
      let info = CLUBS_DATA.find((c) => c.nome === clubName) || null;
      if (!info?.logoUrl) {
        const { data: cacheRow } = await supabase
          .from("clubes_cache")
          .select("nome, nome_curto, cidade, pais, mascote, escudo_url")
          .ilike("nome", clubName)
          .maybeSingle();
        if (cacheRow) {
          info = {
            nome: cacheRow.nome,
            nome_curto: cacheRow.nome_curto || cacheRow.nome,
            serie: "",
            cidade: cacheRow.cidade || "",
            estado: "",
            pais: cacheRow.pais || "",
            mascote: cacheRow.mascote || "",
            logoUrl: cacheRow.escudo_url || "",
          };
        }
      }
      const level = viewMode === "world" ? "country" : viewMode === "country" ? "state" : "city";
      const filter =
        viewMode === "country" ? activeCountry : viewMode === "state" || viewMode === "city" ? activeState : null;
      const { data } = await supabase.rpc("get_heatmap_data", {
        p_club_name: clubName,
        p_level: level,
        p_filter_value: filter,
      });
      const arr = data as unknown as HeatEntry[];
      const total = arr.reduce((s, e) => s + Number(e.votes), 0);
      const top = arr.length ? { region: arr[0].region, votes: Number(arr[0].votes) } : null;
      setter({ name: clubName, info, totalVotes: total, topRegion: top });
    };
    if (compareClubName) run(compareClubName, setCompareData);
    else setCompareData(null);
    if (activeClubName) run(activeClubName, setHeartCompareData);
  }, [compareClubName, activeClubName, viewMode, activeCountry, activeState]);

  const geoStyle = useCallback(
    (feature: any) => {
      const { votes, heartVotes, invaderVotes } = lookupVotesForFeature(feature?.properties);
      const hasVotes = votes > 0;
      // [GUERRA DE CORES]: Invasor atropela Coração quando vence
      const invaderWins = invaderVotes > heartVotes && invaderVotes > 0;
      const fillColor = !hasVotes
        ? "#1E1E22"
        : invaderWins
          ? getColorByVotes(invaderVotes, maxInvaderVotes || 1, INVADER_PALETTE)
          : getColorByVotes(heartVotes || votes, (maxHeartVotes || maxVotes) || 1, HEAT_PALETTE);
      return {
        fillColor,
        fillOpacity: hasVotes ? 0.95 : 0.9,
        color: "#0B0B0C",
        weight: 1.2,
        opacity: 1,
      };
    },
    [lookupVotesForFeature, maxVotes, maxHeartVotes, maxInvaderVotes],
  );

  const onEachFeature = useCallback(
    (feature: any, layer: any) => {
      const { name, votes, heartVotes, invaderVotes } = lookupVotesForFeature(feature?.properties);
      const breakdown = compareClubName
        ? `<div style="color:#ff6200;font-weight:900;font-size:10px;margin-top:2px">❤️ ${fmtV(heartVotes, totalVotes)}</div><div style="color:#b066ff;font-weight:900;font-size:10px">⚔️ ${fmtV(invaderVotes, totalVotes)}</div>`
        : `<div style="color:#ff6200;font-weight:900;font-size:11px;margin-top:2px">${fmtV(votes, totalVotes)}${showNumbers ? " " + t("heatmap.votes_word") : ""}</div>`;
      layer.bindTooltip(
        `<div style="font-family:Verdana,sans-serif"><div style="font-weight:900;font-style:italic;text-transform:uppercase;font-size:11px;color:#fff">${name}</div>${breakdown}</div>`,
        { sticky: true, direction: "top", opacity: 0.95, className: "war-tooltip" },
      );
      layer.on({
        mouseover: (e: any) => {
          const l = e.target;
          l.setStyle({ weight: 2, color: "#ffffff", opacity: 1 });
          l.bringToFront();
        },
        mouseout: (e: any) => {
          const l = e.target;
          l.setStyle({ weight: 1.2, color: "#0B0B0C", opacity: 1 });
        },
        click: () => {
          const featureBbox = getFeatureBounds(feature);
          const featureScope = getFeatureScope(feature?.properties);
          if (viewMode === "world") {
            goCountry(COUNTRY_GEO_TO_DB[name] || name, featureBbox, featureScope);
          } else if (viewMode === "country") {
            goState(resolveBrazilStateName(name, feature?.properties), featureBbox, featureScope);
          } else if (viewMode === "state") {
            goCity(name, activeState || undefined, featureBbox, featureScope);
          }
        },
      });
    },
    [lookupVotesForFeature, viewMode, activeState, goCountry, goState, goCity, compareClubName, t, fmtV, totalVotes, showNumbers],
  );

  const geoKey = useMemo(
    () => `${viewMode}-${activeCountry}-${activeState}-${activeCity}-${maxVotes}-${heatData.length}-${compareClubName || "solo"}-${compareHeatData.length}`,
    [viewMode, activeCountry, activeState, activeCity, maxVotes, heatData.length, compareClubName, compareHeatData.length],
  );
  const mapHardResetKey = useMemo(() => {
    const raw = `${viewMode}|${activeCountry || ""}|${activeState || ""}|${activeCity || ""}`;
    let h = 0;
    for (let i = 0; i < raw.length; i++) {
      h = ((h << 5) - h + raw.charCodeAt(i)) | 0;
    }
    return `map-${viewMode}-${Math.abs(h).toString(36)}`;
  }, [viewMode, activeCountry, activeState, activeCity]);

  const activeClubLogo =
    (heartCompareData?.info?.logoUrl ? heartCompareData.info : activeClubInfo || heartCompareData?.info)?.logoUrl || "";

  // ── Design novo (tela 08) ─────────────────────────────────────────────
  const myCountry = ((simProfile as any)?.pais as string | undefined) || null;
  const myState = ((simProfile as any)?.estado as string | undefined) || null;
  const myCity = ((simProfile as any)?.cidade as string | undefined) || null;
  const regionLabel = (name: string) => (viewMode === "world" ? countryDisplayName(name) : viewMode === "country" ? resolveBrazilStateName(name) || name : name);
  const top = ranking[0] ?? null;
  // nome inteiro do lugar (a sigla "GO" na fonte condensada parecia "60")
  const topShort = !top ? "—" : regionLabel(top.region);
  const lvlKey = viewMode === "world" ? "countries" : viewMode === "country" ? "states" : viewMode === "state" ? "cities" : "hoods";
  const listTitle = t(`heatmap.list_${lvlKey}`);
  const isHeart = !!heartClubName && activeClubName === heartClubName;
  const otherClub = activeClubName && !isHeart ? activeClubName : null;
  const [clubSearchOpen, setClubSearchOpen] = useState(false);
  const mapRef = useRef<L.Map | null>(null);
  // aviso dos gestos do mapa ("use dois dedos" / "use Ctrl + rolagem"): aparece e some sozinho
  const [gestureHint, setGestureHint] = useState<"touch" | "wheel" | null>(null);
  const hintTimer = useRef<number>();
  const showGestureHint = useCallback((kind: "touch" | "wheel") => {
    setGestureHint(kind);
    window.clearTimeout(hintTimer.current);
    hintTimer.current = window.setTimeout(() => setGestureHint(null), 1600);
  }, []);
  useEffect(() => () => window.clearTimeout(hintTimer.current), []);

  // Mundo · <país> · Estado · Cidade: os 3 últimos levam ao lugar do torcedor (o país primeiro, depois desce)
  const pendingRef = useRef<null | "state" | "city">(null);
  useEffect(() => {
    if (viewMode !== "country" || !pendingRef.current || !myState) return;
    const next = pendingRef.current;
    pendingRef.current = next === "city" ? "city" : null;
    void goState(myState);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeCountry, viewMode]);
  useEffect(() => {
    if (viewMode !== "state" || pendingRef.current !== "city" || !myCity) return;
    pendingRef.current = null;
    void goCity(myCity, myState || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeState, viewMode]);
  const jumpTo = (lv: ViewLevel) => {
    if (lv === "world") return goWorld();
    if (!myCountry) return;
    const inMyCountry = !!activeCountry && (isBrazilCountry(activeCountry) ? isBrazilCountry(myCountry) : normalize(activeCountry) === normalize(myCountry));
    if (lv === "country") return void goCountry(myCountry);
    if (lv === "state" && myState) {
      if (inMyCountry) return void goState(myState);
      pendingRef.current = "state";
      return void goCountry(myCountry);
    }
    if (lv === "city" && myCity) {
      if (inMyCountry && activeState && normalize(activeState) === normalize(resolveBrazilStateName(myState || "") || myState || "")) return void goCity(myCity, myState || undefined);
      pendingRef.current = "city";
      if (inMyCountry && myState) return void goState(myState);
      return void goCountry(myCountry);
    }
  };
  const levelInd = useSlidingIndicator<HTMLDivElement>(viewMode);
  const levels: { lv: ViewLevel; label: string; ok: boolean }[] = [
    { lv: "world", label: t("heatmap.world"), ok: true },
    { lv: "country", label: myCountry ? countryDisplayName(myCountry) : t("heatmap.lvl_country"), ok: !!myCountry },
    { lv: "state", label: t("heatmap.lvl_state"), ok: !!myCountry && !!myState },
    { lv: "city", label: t("heatmap.lvl_city"), ok: !!myCountry && !!myCity },
  ];

  const chip = (on: boolean) => cn("hc-press flex h-11 min-w-0 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold lg:h-12 lg:gap-2.5 lg:px-5 lg:text-[17px]", on ? "border-hc-orange bg-hc-orange text-black" : "border-white/[.1] text-hc-text");
  const card = "rounded-card-lg border border-white/[.07] bg-hc-surface";

  const statsRow = (
    <div className="grid grid-cols-3 gap-3" data-testid="heat-stats">
      <div className="rounded-card border border-white/[.08] bg-hc-surface p-4">
        <p className="font-display text-[34px] font-extrabold leading-none tabular-nums">{showNumbers ? fmt(totalVotes) : top ? percentText(Number(top.votes), totalVotes) ?? "—" : "—"}</p>
        <p className="mt-1 text-[15px] text-hc-muted">{showNumbers ? t("heatmap.stat_votes", { count: totalVotes }) : t("heatmap.stat_top_share")}</p>
      </div>
      <div className="rounded-card border border-white/[.08] bg-hc-surface p-4">
        <p className="font-display text-[34px] font-extrabold leading-none tabular-nums">{heatData.filter((e) => Number(e.votes) > 0).length}</p>
        <p className="mt-1 text-[15px] text-hc-muted">{t(`heatmap.stat_${lvlKey}`)}</p>
      </div>
      <div className="min-w-0 rounded-card border border-white/[.08] bg-hc-surface p-4">
        <p
          className={cn(
            "flex h-[34px] items-center overflow-hidden font-display font-extrabold uppercase",
            topShort.length > 7 ? "text-[17px] leading-[17px] [overflow-wrap:anywhere]" : topShort.length > 4 ? "text-[26px] leading-[34px]" : "text-[34px] leading-[34px]",
          )}
          title={topShort}
        >
          <span className={topShort.length > 7 ? "line-clamp-2" : "truncate"}>{topShort}</span>
        </p>
        <p className="mt-1 text-[15px] text-hc-muted">{t(`heatmap.stat_top_${lvlKey}`)}</p>
      </div>
    </div>
  );

  const citySearch = activeClubName ? (
    <div>
      <label className="flex h-14 items-center gap-3 rounded-card border border-white/[.08] bg-hc-surface px-5 text-hc-muted">
        <MapPin className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
        <input
          value={citySearchQuery}
          placeholder={t("heatmap.city_search")}
          aria-label={t("heatmap.city_search")}
          className="min-w-0 flex-1 bg-transparent text-[17px] text-hc-text outline-none placeholder:text-hc-muted"
          onChange={(e) => handleCitySearch(e.target.value)}
          data-testid="city-search"
        />
        {citySearchLoading && <Loader2 className="h-4 w-4 animate-spin text-hc-orange" />}
      </label>
      {citySearchResults.length > 0 && (
        <ul className="mt-2 max-h-56 overflow-y-auto rounded-card border border-white/[.08] bg-hc-surface p-1.5">
          {citySearchResults.map((c, i) => (
            <li key={`${c.city}-${c.state}-${i}`}>
              <button onClick={() => openCityResultTerritory(c)} className="flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-hc-surface-2">
                <span className="min-w-0 truncate text-[16px] font-semibold">
                  {c.city} <span className="font-normal text-hc-muted">· {c.state}</span>
                </span>
                <span className="flex-none text-[16px] font-bold text-hc-orange-text">{fmtV(Number(c.votes), totalVotes)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  ) : null;

  const listCard = (
    <section className={cn(card, "p-5 lg:p-6")} data-testid="heat-list">
      <h2 className="font-display text-[26px] font-extrabold uppercase leading-tight lg:text-[30px]">{listTitle}</h2>
      {ranking.length === 0 ? (
        <p className="py-4 text-[16px] text-hc-muted">{t("heatmap.no_votes_registered")}</p>
      ) : (
        <ul className="mt-2 max-h-[460px] overflow-y-auto pr-1">
          {ranking.map((entry, i) => {
            const v = Number(entry.votes);
            const max = Number(ranking[0].votes) || 1;
            const total = ranking.reduce((a, r) => a + Number(r.votes), 0);
            const iso = viewMode === "world" ? countryIso2FromName(entry.region) : viewMode === "country" ? NAME_TO_UF[normalize(resolveBrazilStateName(entry.region) || entry.region)] : null;
            return (
              <li key={entry.region} className="border-b border-white/[.07] last:border-0">
                <button
                  onClick={() => {
                    if (viewMode === "world") goCountry(entry.region);
                    else if (viewMode === "country") goState(entry.region);
                    else if (viewMode === "state") goCity(entry.region);
                  }}
                  className="w-full py-3.5 text-left"
                  data-testid="heat-row"
                >
                  <span className="flex items-center gap-3">
                    <span className="w-6 flex-none font-display text-[22px] font-extrabold text-hc-muted">{i + 1}</span>
                    {iso && <span className="flex-none rounded-md bg-hc-surface-3 px-2 py-0.5 text-[13px] font-bold text-hc-text-2">{iso.toUpperCase()}</span>}
                    <span className="min-w-0 flex-1 truncate text-[18px] font-semibold">{regionLabel(entry.region)}</span>
                    <span className="flex-none font-display text-[24px] font-extrabold tabular-nums">{fmtV(v, total)}</span>
                  </span>
                  <span className="mt-2.5 block h-1.5 w-full overflow-hidden rounded-full bg-hc-surface-3 pl-9">
                    <span className="block h-full rounded-full bg-hc-orange" style={{ width: `${Math.max(3, (v / max) * 100)}%` }} />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );

  return (
    <div className="isolate min-h-screen overflow-x-hidden bg-hc-bg pb-24 text-hc-text">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        {bossMode ? (
          <QuemManda onClose={() => setBossMode(false)} onPickClub={pickClubFromBoss} heartClubName={heartClubName} />
        ) : (
        <>
        {/* Título + subtítulo fixo; no computador o clube / todos fica à direita */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="relative pr-14 lg:pr-0">
            <button onClick={() => setClubSearchOpen((v) => !v)} className="hc-press absolute right-0 top-0 grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 text-hc-text lg:hidden" aria-label={t("heatmap.search_club")} aria-expanded={clubSearchOpen} data-testid="club-search-toggle-mobile">
              {clubSearchOpen ? <X className="h-5 w-5" aria-hidden /> : <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />}
            </button>
            <h1 className="font-display text-[44px] font-extrabold leading-none lg:text-[72px]">{t("heatmap.title")}</h1>
            <p className="mt-1.5 max-w-[640px] text-[17px] leading-snug text-hc-muted lg:text-[20px]">{t("heatmap.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2 lg:gap-2.5" data-testid="club-toggle">
            {heartClubName && (
              <button
                onClick={() => {
                  resetToHeart();
                  pickedHereRef.current = true;
                  setExplicitGeneral(false);
                  setActiveClubName(heartClubName);
                  setActiveClubInfo(CLUBS_DATA.find((c) => c.nome === heartClubName) || null);
                }}
                aria-pressed={isHeart}
                className={cn(chip(isHeart), "pl-2")}
                data-testid="toggle-heart"
              >
                <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white/90 lg:h-9 lg:w-9">
                  <ClubLogo src={(isHeart && activeClubLogo) || CLUBS_DATA.find((c) => c.nome === heartClubName)?.logoUrl || undefined} alt={heartClubName} clubName={heartClubName} className="!h-[72%] !w-[72%] object-contain" />
                </span>
                {clubDisplayName(heartClubName)}
              </button>
            )}
            {otherClub && (
              <button aria-pressed className={cn(chip(true), "pl-2")} data-testid="toggle-other">
                <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-white/90 lg:h-9 lg:w-9">
                  <ClubLogo src={activeClubLogo || undefined} alt={otherClub} clubName={otherClub} className="!h-[72%] !w-[72%] object-contain" />
                </span>
                {clubDisplayName(otherClub)}
              </button>
            )}
            <button
              onClick={() => {
                setActiveClubName("");
                setExplicitGeneral(true);
                setActiveClubInfo(null);
                setCompareClubName(null);
              }}
              aria-pressed={!activeClubName}
              className={chip(!activeClubName)}
              data-testid="toggle-all"
            >
              {t("heatmap.all_clubs")}
            </button>
            <button onClick={() => setClubSearchOpen((v) => !v)} className="hc-press hidden h-11 w-11 flex-none place-items-center lg:grid lg:h-12 lg:w-12 rounded-full border border-white/[.1] text-hc-text" aria-label={t("heatmap.search_club")} aria-expanded={clubSearchOpen} data-testid="club-search-toggle">
              {clubSearchOpen ? <X className="h-5 w-5" aria-hidden /> : <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />}
            </button>
          </div>
        </div>

        {/* Ver o mapa de outro clube */}
        {clubSearchOpen && (
          <div className="relative z-[5000] mt-4 lg:ml-auto lg:max-w-[420px]">
            <label className="flex h-14 items-center gap-3 rounded-full border border-white/[.08] bg-hc-surface px-5 text-hc-muted">
              <Search className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
              <input
                autoFocus
                value={searchQuery}
                placeholder={t("heatmap.search_club")}
                aria-label={t("heatmap.search_club")}
                className="min-w-0 flex-1 bg-transparent text-[17px] text-hc-text outline-none placeholder:text-hc-muted"
                onChange={(e) => handleSearch(e.target.value)}
              />
            </label>
            {searchResults.length > 0 && (
              <ul className="absolute left-0 right-0 top-16 max-h-72 overflow-y-auto rounded-card border border-white/[.08] bg-hc-surface p-1.5 shadow-2xl">
                {searchResults.map((club) => (
                  <li key={club.id}>
                    <button
                      onMouseDown={(e) => {
                        e.preventDefault();
                        selectClub(club);
                        setClubSearchOpen(false);
                      }}
                      className="flex w-full items-center gap-3 rounded-xl p-2.5 text-left hover:bg-hc-surface-2"
                    >
                      <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-hc-surface-3">
                        <ClubLogo src={club.logo} alt={club.name} clubName={club.name} className="!h-[72%] !w-[72%] object-contain" />
                      </span>
                      <span className="min-w-0">
                        <span className="block truncate text-[16px] font-semibold">{club.name}</span>
                        <span className="block truncate text-[13px] text-hc-muted">{club.location}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <div className="mt-6 grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:gap-7">
          <div className="space-y-4">
            {/* Mundo · Brasil · Estado · Cidade */}
            <div ref={levelInd.ref} className="relative flex gap-1 rounded-full border border-white/[.08] bg-hc-surface p-1.5" role="tablist" data-testid="level-tabs">
              <span aria-hidden className={cn("hc-slide-ind rounded-full bg-white", levelInd.ready && "hc-slide-ind-anim")} style={levelInd.style} />
              {levels.map((l) => (
                <button
                  key={l.lv}
                  role="tab"
                  aria-selected={viewMode === l.lv}
                  disabled={!l.ok}
                  onClick={() => jumpTo(l.lv)}
                  data-active={viewMode === l.lv ? "true" : "false"}
                  className={cn("relative z-10 h-11 min-w-0 flex-1 truncate rounded-full px-2 text-[16px] font-semibold transition-colors duration-hc-base disabled:opacity-40 lg:h-12 lg:text-[18px]", viewMode === l.lv ? cn("text-black", !levelInd.measured && "bg-white") : "text-hc-text-2")}
                  data-testid={`level-${l.lv}`}
                >
                  {l.label}
                </button>
              ))}
            </div>
            {/* onde está agora (Mundo › Brasil › Goiás › Goiânia) */}
            {breadcrumbs.length > 1 && (
              <nav className="flex flex-wrap items-center gap-1 text-[15px] text-hc-muted" aria-label={t("heatmap.where")} data-testid="heat-crumbs">
                <button onClick={goWorld} className="font-semibold hover:text-hc-text">{t("heatmap.world")}</button>
                {breadcrumbs.slice(1).map((bc, i) => (
                  <span key={i} className="flex items-center gap-1">
                    <ChevronRight className="h-4 w-4" aria-hidden />
                    <button onClick={() => handleCrumb(bc)} className={cn("font-semibold hover:text-hc-text", i === breadcrumbs.length - 2 && "text-hc-text")}>
                      {bc.level === "country" ? countryDisplayName(bc.label) : bc.label}
                    </button>
                  </span>
                ))}
              </nav>
            )}

            {/* MAPA */}
            <div className="relative h-[440px] overflow-hidden rounded-card-lg border border-white/[.07] bg-hc-surface sm:h-[520px] lg:h-[680px]" data-testid="heat-map">
              <div className="pointer-events-none absolute inset-0 z-[400]" style={{ background: "radial-gradient(circle at 50% 55%, rgba(255,107,0,.10), transparent 60%)" }} aria-hidden />
              <MapContainer
                /* o mapa é UM só e fica montado: trocar de nível voa até o lugar (antes era recriado a cada nível e dava pulos) */
                center={mapCenter}
                zoom={mapZoom}
                minZoom={2}
                maxZoom={19}
                worldCopyJump={false}
                style={{ width: "100%", height: "100%", background: "transparent" }}
                scrollWheelZoom={false}
                zoomControl={false}
                attributionControl={viewMode === "world"}
              >
                <MapGrab mapRef={mapRef} />
                <MapGestures onHint={showGestureHint} />
                {viewMode === "world" && (
                  <TileLayer
                    attribution="&copy; Esri &copy; OSM"
                    url="https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}"
                    maxNativeZoom={16}
                    opacity={0.35}
                  />
                )}
                <FlyController center={mapCenter} zoom={mapZoom} bbox={mapBbox} lockBounds={viewMode !== "world"} />
                <ResizeFix />
                {viewMode !== "world" && !mapBbox && (
                  <FitToGeoJson
                    data={parentFeature ? { type: "FeatureCollection", features: [parentFeature] } : isolatedGeo}
                    deps={[mapHardResetKey, parentFeature, isolatedGeo]}
                  />
                )}
                {isolatedGeo && <GeoJSON key={geoKey} data={isolatedGeo} style={geoStyle as any} onEachFeature={onEachFeature} />}
                {parentFeature && viewMode !== "world" && (
                  <GeoJSON key={`parent-outline-${geoKey}`} data={parentFeature} style={{ fill: false, color: "#3A3A40", weight: 1, opacity: 1, interactive: false } as any} />
                )}
              </MapContainer>

              {/* aviso dos gestos: não recebe toque (a página continua rolando por baixo) */}
              <div
                aria-hidden={!gestureHint}
                className={cn(
                  "pointer-events-none absolute inset-0 z-[600] grid place-items-center bg-black/45 px-8 text-center transition-opacity duration-hc-base",
                  gestureHint ? "opacity-100" : "opacity-0",
                )}
                data-testid="map-gesture-hint"
              >
                <p className="font-display text-[26px] font-extrabold uppercase leading-tight text-white lg:text-[30px]" role="status">
                  {gestureHint === "touch" ? t("heatmap.hint_two_fingers") : gestureHint === "wheel" ? t(/Mac|iPhone|iPad/.test(navigator.platform) ? "heatmap.hint_cmd_zoom" : "heatmap.hint_ctrl_zoom") : ""}
                </p>
              </div>

              {/* MAIOR CONCENTRAÇÃO */}
              {top && Number(top.votes) > 0 && (
                <div className="absolute left-3 top-3 z-[500] max-w-[62%] rounded-card border border-white/[.08] bg-hc-bg/90 px-4 py-3 backdrop-blur lg:left-5 lg:top-5" data-testid="heat-top">
                  <p className="text-[12px] font-semibold uppercase tracking-[.1em] text-hc-muted lg:text-[13px]">{t("heatmap.top_concentration")}</p>
                  <p className="truncate font-display text-[26px] font-extrabold uppercase leading-tight lg:text-[30px]">{regionLabel(top.region)}</p>
                  {ranking[1] && Number(ranking[1].votes) > 0 && (
                    <p className="flex items-center gap-1.5 truncate text-[14px] text-hc-orange-text lg:text-[15px]">
                      <MapPin className="h-4 w-4 flex-none" aria-hidden /> {t("heatmap.then", { name: regionLabel(ranking[1].region) })}
                    </p>
                  )}
                </div>
              )}

              {/* + e − */}
              <div className="absolute right-3 top-3 z-[500] flex flex-col gap-2 lg:right-5 lg:top-5">
                <button onClick={() => mapRef.current?.zoomIn()} className="hc-press grid h-11 w-11 place-items-center rounded-[14px] border border-white/[.1] bg-hc-bg/90 text-hc-text" aria-label={t("heatmap.zoom_in")}>
                  <Plus className="h-5 w-5" aria-hidden />
                </button>
                <button onClick={() => mapRef.current?.zoomOut()} className="hc-press grid h-11 w-11 place-items-center rounded-[14px] border border-white/[.1] bg-hc-bg/90 text-hc-text" aria-label={t("heatmap.zoom_out")}>
                  <Minus className="h-5 w-5" aria-hidden />
                </button>
                {/* Centralizar de novo no lugar que está aberto (mundo, país, estado ou cidade) */}
                <button
                  onClick={() => {
                    const m = mapRef.current;
                    if (!m) return;
                    if (viewMode !== "world" && mapBbox) {
                      const [south, north, west, east] = mapBbox;
                      m.flyToBounds([[south, west], [north, east]], { padding: [24, 24], duration: 0.6 });
                    } else m.flyTo(viewMode === "world" ? worldCenter() : mapCenter, viewMode === "world" ? 2 : mapZoom, { duration: 0.6 });
                  }}
                  className="hc-press grid h-11 w-11 place-items-center rounded-[14px] border border-white/[.1] bg-hc-bg/90 text-hc-text"
                  aria-label={t("heatmap.recenter")}
                  title={t("heatmap.recenter")}
                  data-testid="map-recenter"
                >
                  <LocateFixed className="h-5 w-5" aria-hidden />
                </button>
              </div>

              {(loading || geoLoading) && (
                <div className="absolute bottom-14 left-1/2 z-[500] flex -translate-x-1/2 items-center gap-2 rounded-full bg-hc-bg/90 px-4 py-2 text-[14px] text-hc-text-2">
                  <Loader2 className="h-4 w-4 animate-spin text-hc-orange" /> {loading ? t("heatmap.loading_votes") : t("heatmap.loading_territory")}
                </div>
              )}
              {!loading && !geoLoading && !currentGeo?.features?.length && viewMode !== "world" && (
                <div className="absolute bottom-14 left-3 right-3 z-[500] rounded-xl bg-hc-bg/90 px-3 py-2 text-[13px] text-hc-muted">{t("heatmap.no_outline")}</div>
              )}

              {/* Menos ▬▬▬ Mais */}
              <div className="absolute bottom-3 left-3 z-[500] flex items-center gap-3 rounded-full bg-hc-bg/70 px-3 py-1.5 text-[14px] text-hc-text-2 lg:bottom-5 lg:left-5" data-testid="heat-legend">
                <span>{t("heatmap.less")}</span>
                <span className="h-2 w-28 rounded-full sm:w-40" style={{ background: `linear-gradient(90deg, ${HEAT_PALETTE.join(",")})` }} />
                <span>{t("heatmap.more")}</span>
              </div>
            </div>

            {/* celular: números, cidade e lista embaixo do mapa */}
            <div className="space-y-4 lg:hidden">
              {statsRow}
              {citySearch}
            </div>
          </div>

          <aside className="space-y-4">
            <div className="hidden space-y-4 lg:block">
              {statsRow}
              {citySearch}
            </div>

            {/* Clube do mapa (e o que está sendo comparado) */}
            {compareData && activeClubName && (
              <div className="grid grid-cols-2 gap-3" data-testid="heat-compare">
                {[
                  { name: activeClubName, logo: activeClubLogo, d: heartCompareData, label: t("heatmap.heart_label") },
                  { name: compareData.name, logo: compareData.info?.logoUrl, d: compareData, label: t("heatmap.vs_label") },
                ].map((c, i) => (
                  <div key={i} className="relative rounded-card border border-white/[.08] bg-hc-surface p-4">
                    {i === 1 && (
                      <button onClick={() => setCompareClubName(null)} className="absolute right-2 top-2 grid h-8 w-8 place-items-center rounded-full bg-hc-surface-2" aria-label={t("inicio.close")}>
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <ClubLogo src={c.logo || undefined} alt={c.name} clubName={c.name} size="sm" />
                    <p className="mt-2 text-[13px] text-hc-muted">{c.label}</p>
                    <p className="truncate text-[16px] font-semibold">{clubDisplayName(c.name)}</p>
                    {showNumbers && c.d && <p className="font-display text-[24px] font-extrabold">{fmt(c.d.totalVotes)}</p>}
                    {c.d?.topRegion && <p className="truncate text-[13px] text-hc-muted">{t("heatmap.top")} {c.d.topRegion.region} ({fmtV(c.d.topRegion.votes, c.d.totalVotes)})</p>}
                    {i === 1 && compareData.totalVotes === 0 && <p className="mt-1 text-[13px] text-hc-orange-text">{t("heatmap.no_votes_yet")}</p>}
                  </div>
                ))}
              </div>
            )}

            {listCard}

            {/* Clubes mais votados na cidade (recorte Cidade) */}
            {viewMode === "city" && activeCity && (
              <section className={cn(card, "p-5 lg:p-6")} data-testid="city-clubs">
                <h2 className="font-display text-[22px] font-extrabold uppercase leading-tight">{t("heatmap.top_clubs_in", { city: activeCity })}</h2>
                {cityClubs.length === 0 ? (
                  <p className="py-3 text-[15px] text-hc-muted">{t("heatmap.loading")}</p>
                ) : (
                  <ul className="mt-2 max-h-[360px] overflow-y-auto">
                    {cityClubs.map((c, i) => {
                      const logoSrc = clubLogos[c.club] || CLUBS_DATA.find((cd) => cd.nome === c.club)?.logoUrl || null;
                      const mine = c.club === heartClubName;
                      return (
                        <li key={c.club} className={cn("flex items-center gap-3 border-b border-white/[.07] py-3 last:border-0", mine && "text-hc-orange-text")}>
                          <span className="w-6 font-display text-[18px] font-extrabold text-hc-muted">{i + 1}</span>
                          <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-hc-surface-3">
                            <ClubLogo src={logoSrc} alt={c.club} clubName={c.club} className="!h-[72%] !w-[72%] object-contain" />
                          </span>
                          <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{clubDisplayName(c.club)}</span>
                          <span className="flex-none text-[16px] font-bold tabular-nums">{fmtV(Number(c.votes), cityClubs.reduce((a, r) => a + Number(r.votes), 0))}</span>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}

            {/* Chamado para pintar a cidade do torcedor */}
            {activeClubName && (simProfile as any)?.cidade && (
              <section className={cn(card, "p-5 lg:p-6")} data-testid="defend-city">
                <p className="font-display text-[22px] font-extrabold uppercase leading-tight">{t("heatmap.defend_title", { city: (simProfile as any).cidade })}</p>
                <p className="mt-1 text-[16px] text-hc-muted">{t("heatmap.defend_sub", { city: (simProfile as any).cidade })}</p>
                <button onClick={() => setShareOpen(true)} className="hc-press mt-4 flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-hc-orange text-[18px] font-bold text-black" data-testid="defend-city-btn">
                  <Megaphone className="h-5 w-5" aria-hidden /> {t("heatmap.defend_btn")}
                </button>
                <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={(simProfile as any)?.codigo_indicacao ?? user?.id} />
              </section>
            )}

            {/* Quem manda no mundo? */}
            <button onClick={() => setBossMode(true)} className={cn(card, "hc-press flex w-full items-center gap-4 p-5 text-left")} data-testid="open-quem-manda">
              <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-[var(--hc-orange-bg)] text-hc-orange-text">
                <Crown className="h-6 w-6" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-[22px] font-extrabold uppercase leading-tight">{t("quem_manda.cta")}</span>
                <span className="block text-[15px] text-hc-muted">{t("quem_manda.cta_sub")}</span>
              </span>
              <ChevronRight className="h-5 w-5 flex-none text-hc-text-2" aria-hidden />
            </button>
          </aside>
        </div>
        </>
        )}
      </main>
      <style>{`.war-tooltip { background: rgba(0,0,0,0.92) !important; border: 1px solid rgba(255,98,0,0.5) !important; border-radius: 8px !important; padding: 6px 10px !important; color: #fff !important; box-shadow: 0 4px 20px rgba(255,98,0,0.25) !important; }.war-tooltip::before { display: none !important; }.leaflet-container { font-family: Verdana, sans-serif; z-index: 0; }.leaflet-pane, .leaflet-top, .leaflet-bottom, .leaflet-control { z-index: 1 !important; }.leaflet-tooltip { z-index: 2 !important; }`}</style>
      {addressChecked && !addressConfirmed && (
        <div className="fixed inset-0 z-40 bg-black/85 backdrop-blur-md flex items-center justify-center">
          <div className="text-center space-y-4 px-6">
            <MapPin className="w-12 h-12 text-[#ff6200] mx-auto" />
            <h2 className="text-xl font-black italic uppercase text-white">{t("heatmap.confirm_territory")}</h2>
            <p className="text-zinc-400 text-sm italic max-w-sm mx-auto">
              {t("heatmap.blocked_until_confirm")}
            </p>
            <Button
              onClick={() => setAddressOpen(true)}
              className="bg-[#ff6200] hover:bg-[#ff8230] text-white font-black italic uppercase h-12 px-6 rounded-2xl"
            >
              {t("heatmap.open_confirmation")}
            </Button>
          </div>
        </div>
      )}
      <AddressModal
        open={addressOpen}
        allowSkipBairro
        onSkipBairro={recordBairroDismiss}
        onOpenChange={(v: boolean) => {
          const forceOnboarding =
            new URLSearchParams(window.location.search).get("force_onboarding") === "1";
          // Em modo teste do master, permite fechar livremente o modal.
          if (!v && !addressConfirmed && !forceOnboarding) return;
          setAddressOpen(v);
        }}
        clubName={heartClubName}
        onSuccess={() => setAddressReloadKey((k) => k + 1)}
      />
      {/* Pedido opcional do bairro (2ª visita em diante) */}
      <AddressModal
        open={bairroOpen}
        bairroOnly={
          bairroOpen && simProfile
            ? {
                name: (simProfile as any).cidade,
                state: (simProfile as any).estado,
                country: (simProfile as any).pais || "Brasil",
                center:
                  (simProfile as any).longitude != null && (simProfile as any).latitude != null
                    ? [Number((simProfile as any).longitude), Number((simProfile as any).latitude)]
                    : null,
              }
            : null
        }
        onSkip={dismissBairro}
        onOpenChange={(v: boolean) => {
          if (!v && bairroOpen) dismissBairro();
        }}
        clubName={heartClubName}
        onSuccess={() => {
          setBairroOpen(false);
          void refreshProfile?.().catch?.(() => {});
          setAddressReloadKey((k) => k + 1);
        }}
      />
    </div>
  );
};

export default MapaCalor;

/**
 * [RODAPÉ TÉCNICO]
 * ARQUIVO: src/pages/MapaCalor.tsx
 * VERSÃO: 4.1
 * - FIX: Lógica de lookup de votos unificada para suportar Nome e Sigla (UF) simultaneamente.
 * - Estética War Room preservada.
 */
