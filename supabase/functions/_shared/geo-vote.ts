/**
 * [MÓDULO]: Cidade do torcedor pela internet, por MAIORIA. Uma fonte só erra (a Vivo de Goiânia aparecia como
 * "Poços de Caldas"), então 7 serviços respondem ao mesmo tempo e só vale a cidade em que pelo menos 2 concordam.
 * Sem acordo → cidade nula: a tela pergunta "Em qual cidade você mora?" em vez de chutar errado.
 */
export type GeoAnswer = { cidade: string | null; estado: string | null; pais: string | null; lat: number | null; lng: number | null };

export const geoKey = (s: string | null | undefined) =>
  String(s ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const text = (v: unknown) => (typeof v === "string" && v.trim() ? v.trim() : null);
const num = (v: unknown) => {
  const n = v === null || v === undefined || v === "" ? NaN : Number(v);
  return Number.isFinite(n) ? n : null;
};
const country = (v: unknown) => {
  const s = text(v);
  return s && /^(br|brazil|brasil)$/i.test(s) ? "Brasil" : s;
};
/** Entre grafias iguais, fica a que tem acento ("Goiânia", não "Goiania"). */
const accents = (s: string | null) => (s ?? "").normalize("NFD").replace(/[^\u0300-\u036f]/g, "").length;
const best = (l: (string | null)[]) => l.filter(Boolean).sort((a, b) => accents(b) - accents(a))[0] ?? null;

export const SOURCES: { url: (ip: string) => string; read: (j: any) => GeoAnswer }[] = [
  {
    url: (ip) => `https://ipwho.is/${ip}?lang=pt-BR&fields=success,country,region,city,latitude,longitude`,
    read: (j) => ({ cidade: j?.success === false ? null : text(j?.city), estado: text(j?.region), pais: country(j?.country), lat: num(j?.latitude), lng: num(j?.longitude) }),
  },
  {
    url: (ip) => `https://get.geojs.io/v1/ip/geo/${ip}.json`,
    read: (j) => ({ cidade: text(j?.city), estado: text(j?.region), pais: country(j?.country), lat: num(j?.latitude), lng: num(j?.longitude) }),
  },
  {
    url: (ip) => `https://ipinfo.io/${ip}/json`,
    read: (j) => {
      const [lat, lng] = String(j?.loc ?? "").split(",");
      // este serviço só manda a sigla do país: serve para o Brasil; nos outros, o nome vem das demais fontes
      return { cidade: text(j?.city), estado: text(j?.region), pais: j?.country === "BR" ? "Brasil" : null, lat: num(lat), lng: num(lng) };
    },
  },
  {
    url: (ip) => `https://api.db-ip.com/v2/free/${ip}`,
    // às vezes vem com o bairro junto: "Goiânia (Setor Bueno)"
    read: (j) => ({ cidade: text(String(j?.city ?? "").replace(/\s*\(.*$/, "")), estado: text(j?.stateProv), pais: country(j?.countryName), lat: null, lng: null }),
  },
  {
    url: (ip) => `https://free.freeipapi.com/api/json/${ip}`,
    read: (j) => ({ cidade: text(j?.cityName), estado: text(j?.regionName), pais: country(j?.countryName), lat: num(j?.latitude), lng: num(j?.longitude) }),
  },
  {
    url: (ip) => `https://api.ipapi.is/?q=${ip}`,
    read: (j) => ({ cidade: text(j?.location?.city), estado: text(j?.location?.state), pais: country(j?.location?.country), lat: num(j?.location?.latitude), lng: num(j?.location?.longitude) }),
  },
];

/** `answers[0]` é a fonte principal (nomes em português). */
export function voteCity(answers: (GeoAnswer | null)[]): GeoAnswer {
  const ok = answers.filter((a): a is GeoAnswer => !!a);
  const groups = new Map<string, GeoAnswer[]>();
  for (const a of ok) if (geoKey(a.cidade)) groups.set(geoKey(a.cidade), [...(groups.get(geoKey(a.cidade)) ?? []), a]);
  const ranked = [...groups.values()].sort((a, b) => b.length - a.length);
  const win = ranked[0];
  const agreed = !!win && win.length >= 2 && (ranked[1]?.length ?? 0) < win.length;
  if (!agreed) return { cidade: null, estado: null, pais: best(ok.map((a) => a.pais)), lat: null, lng: null };
  const spot = win.find((a) => a.lat !== null && a.lng !== null);
  return { cidade: best(win.map((a) => a.cidade)), estado: best(win.map((a) => a.estado)), pais: win.find((a) => a.pais)?.pais ?? null, lat: spot?.lat ?? null, lng: spot?.lng ?? null };
}

/** Pergunta às outras fontes ao mesmo tempo; quem demorar mais de 2,5 s ou falhar fica de fora. */
export const askSources = (ip: string, ms = 2500): Promise<(GeoAnswer | null)[]> =>
  Promise.all(
    SOURCES.map(async (s) => {
      try {
        const r = await fetch(s.url(ip), { signal: AbortSignal.timeout(ms) });
        return r.ok ? s.read(await r.json()) : null;
      } catch {
        return null;
      }
    }),
  );
