/**
 * [EDGE FUNCTION]: geo-ip
 * Resolve a localização aproximada (continente, país, estado, cidade, bairro, lat/lng, ISP)
 * via IP do request. A cidade é decidida por maioria entre 7 serviços (ver _shared/geo-vote.ts): um só errava. Sem JWT.
 */
import { askSources, geoKey, voteCity } from "../_shared/geo-vote.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const cache = new Map<string, { at: number; data: any }>();
const TTL_MS = 60 * 60 * 1000;

const rate = new Map<string, number[]>();
function rateLimited(ip: string) {
  const now = Date.now();
  const arr = (rate.get(ip) || []).filter((t) => now - t < 60_000);
  arr.push(now);
  rate.set(ip, arr);
  return arr.length > 30;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  const fwd = req.headers.get("x-forwarded-for") || "";
  const ip = (fwd.split(",")[0] || "").trim() || "0.0.0.0";

  if (rateLimited(ip)) {
    return new Response(JSON.stringify({ error: "rate_limited" }), {
      status: 429,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  const cached = cache.get(ip);
  if (cached && Date.now() - cached.at < TTL_MS) {
    return new Response(JSON.stringify(cached.data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const url = `http://ip-api.com/json/${ip === "0.0.0.0" ? "" : ip}?fields=status,continent,country,regionName,city,district,query,isp,org,lat,lon,mobile&lang=pt-BR`;
    const [j, others] = await Promise.all([
      fetch(url, { signal: AbortSignal.timeout(3000) }).then((r) => r.json()).catch(() => ({})),
      ip === "0.0.0.0" ? Promise.resolve([]) : askSources(ip),
    ]);
    const main = j.status === "success";
    if (!main && !others.some(Boolean)) {
      const empty = { ip, continente: null, pais: null, estado: null, cidade: null, bairro: null, lat: null, lng: null, isp: null };
      return new Response(JSON.stringify(empty), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }
    const place = voteCity([
      main ? { cidade: j.city || null, estado: j.regionName || null, pais: j.country || null, lat: typeof j.lat === "number" ? j.lat : null, lng: typeof j.lon === "number" ? j.lon : null } : null,
      ...others,
    ]);
    const sameCity = main && !!place.cidade && geoKey(place.cidade) === geoKey(j.city);
    const data = {
      ip: j.query || ip,
      continente: j.continent || null,
      pais: place.pais,
      estado: place.estado,
      cidade: place.cidade,
      bairro: sameCity ? j.district || null : null,
      lat: place.lat,
      lng: place.lng,
      movel: j.mobile === true, // internet do celular (4G/5G): a cidade é menos certa, só serve para perguntar
      isp: j.isp || j.org || null,
    };
    cache.set(ip, { at: Date.now(), data });
    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch {
    return new Response(JSON.stringify({ error: "lookup_failed" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
