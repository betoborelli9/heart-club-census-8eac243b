/**
 * [CAMINHO]: src/lib/hoods.ts
 * [MÓDULO]: Bairros para o autocomplete (ficha do censo e janela do Mapa de Calor).
 * Brasil: um arquivo por estado em /data/bairros (IBGE Censo 2022 + OpenStreetMap + lista do próprio mapa), baixado só quando a
 * pessoa vai digitar o bairro. Resto do mundo: busca ao vivo enquanto digita (Photon/OpenStreetMap e Mapbox).
 */
import { searchKey } from "@/lib/search-key";
import { toUf } from "@/lib/uf";

export type Hood = { id: string; text: string; detail?: string; place_name: string; center: number[] | null };
type CityRef = { name: string; state?: string | null; country?: string | null; center?: number[] | null };
type StateFile = Record<string, [name: string, lat: number | null, lng: number | null][]>;

const MAPBOX_TOKEN = import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN;
const OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
const isBrazil = (country?: string | null) => !country || ["brasil", "brazil", "br"].includes(searchKey(country));

const files = new Map<string, Promise<StateFile>>();
function loadState(uf: string) {
  let file = files.get(uf);
  if (!file) {
    file = fetch(`/data/bairros/${uf}.json`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .catch((e) => {
        console.warn("[BAIRROS] base não carregou", uf, e);
        files.delete(uf); // tenta de novo na próxima
        return {};
      });
    files.set(uf, file);
  }
  return file;
}

/** Todos os bairros conhecidos de uma cidade do Brasil (vazio quando a cidade não tem bairro em nenhuma base). */
export async function brazilHoods(city: CityRef): Promise<Hood[]> {
  const uf = isBrazil(city.country) ? toUf(city.state) : null;
  if (!uf) return [];
  const rows = (await loadState(uf))[searchKey(city.name)] ?? [];
  return rows.map(([text, lat, lng]) => ({
    id: `br-${searchKey(text)}`,
    text,
    place_name: `${text}, ${city.name}`,
    center: lat != null && lng != null ? [lng, lat] : (city.center ?? null),
  }));
}

async function getJson(url: string, init: RequestInit = {}, ms = 9000) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, { ...init, signal: ctrl.signal });
    return r.ok ? await r.json() : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Bairros de qualquer cidade do mundo pelo OpenStreetMap, tentando mais de um servidor. */
export async function worldHoods(city: CityRef): Promise<Hood[]> {
  const find = (state?: string | null) =>
    getJson(`https://nominatim.openstreetmap.org/search?${new URLSearchParams({ city: city.name, ...(state ? { state } : {}), country: city.country || "", format: "jsonv2", limit: "1" })}`);
  const place = (city.state && (await find(city.state))?.[0]) || (await find())?.[0];
  const areaId = place?.osm_type === "relation" ? 3600000000 + Number(place.osm_id) : null;
  const [lng, lat] = city.center ?? [Number(place?.lon), Number(place?.lat)];
  if (!areaId && !Number.isFinite(lat)) return [];
  const where = areaId ? "(area.a)" : `(around:8000,${lat},${lng})`;
  const query = `[out:json][timeout:20];${areaId ? `area(${areaId})->.a;` : ""}(nwr["place"~"^(suburb|neighbourhood|quarter)$"]["name"]${where};${areaId ? `relation["boundary"="administrative"]["admin_level"~"^(9|10|11)$"]["name"](area.a);` : ""});out tags center 6000;`;
  for (const server of OVERPASS) {
    const data = await getJson(server, { method: "POST", body: `data=${encodeURIComponent(query)}`, headers: { "Content-Type": "application/x-www-form-urlencoded" } }, 15000);
    if (!data?.elements) continue; // servidor fora do ar: tenta o próximo
    return data.elements.map((e: any) => {
      const tags = e.tags || {};
      // nome em outro alfabeto (japonês, árabe...): usa a versão em português ou inglês, que é o que a pessoa consegue digitar
      const latin = /\p{Script=Latin}/u.test(tags.name || "");
      const text = String(latin ? tags.name : tags["name:pt"] || tags["name:en"] || tags.name || "").trim();
      return { id: `${e.type}-${e.id}`, text, place_name: `${text}, ${city.name}`, center: [e.center?.lon ?? e.lon, e.center?.lat ?? e.lat] };
    });
  }
  return [];
}

const km = (a: number[], b: number[]) => {
  const rad = Math.PI / 180;
  const x = (b[0] - a[0]) * rad * Math.cos(((a[1] + b[1]) / 2) * rad);
  return Math.hypot(x, (b[1] - a[1]) * rad) * 6371;
};

/** Bairros do mundo todo enquanto digita (Photon, base do OpenStreetMap feita para autocomplete): só os que ficam perto da cidade. */
async function photonHoods(query: string, city: CityRef): Promise<Hood[]> {
  if (!city.center) return [];
  const [lng, lat] = city.center;
  const tags = ["suburb", "neighbourhood", "quarter"].map((v) => `&osm_tag=place:${v}`).join("");
  const data = await getJson(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&lat=${lat}&lon=${lng}&zoom=11&location_bias_scale=0.1&limit=15&lang=en${tags}`, {}, 6000);
  const home = searchKey(city.name).slice(0, 4);
  return (data?.features || [])
    .map((f: any) => ({ f, d: km(city.center!, f.geometry.coordinates) }))
    .filter(({ f, d }: any) => f.properties?.name && d <= 20)
    .map(({ f }: any) => {
      const town = String(f.properties.city || "");
      const other = town && searchKey(town).slice(0, 4) !== home ? town : undefined; // cidade vizinha: mostra o nome para não confundir
      return { id: `ph-${f.properties.osm_type}${f.properties.osm_id}`, text: f.properties.name, detail: other, place_name: `${f.properties.name}, ${town || city.name}`, center: f.geometry.coordinates };
    });
}

/** Bairros do Mapbox enquanto digita: só aceita resultado da própria cidade. */
async function mapboxHoods(query: string, city: CityRef): Promise<Hood[]> {
  if (!MAPBOX_TOKEN) return [];
  const near = city.center ? `&proximity=${city.center[0]},${city.center[1]}` : "";
  const data = await getJson(`https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(`${query}, ${city.name}`)}.json?access_token=${MAPBOX_TOKEN}&types=neighborhood,locality&language=pt&autocomplete=true&limit=8${near}`, {}, 6000);
  const home = searchKey(city.name);
  return (data?.features || [])
    .filter((f: any) => (f.context || []).some((c: any) => /^(place|district|region)/.test(String(c.id)) && searchKey(c.text) === home))
    .map((f: any) => ({ id: f.id, text: f.text, place_name: f.place_name, center: f.center }));
}

/** Busca ao vivo do que está sendo digitado, para cidade sem lista ou bairro que a lista não tem. */
export async function typedHoods(query: string, city: CityRef): Promise<Hood[]> {
  const q = searchKey(query);
  if (q.length < 2) return [];
  const seen = new Set<string>();
  const [mapbox, photon] = await Promise.all([mapboxHoods(query, city), photonHoods(query, city)]);
  return [...mapbox, ...photon].filter((h) => {
    const k = searchKey(h.text);
    if (!k.includes(q) || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}
