/**
 * [CAMINHO]: src/components/dashboard/MapaTorcidaCard.tsx
 * [MÓDULO]: "📍 Mapa da torcida" do Painel (visual novo): mapa-múndi pequeno com os países onde há torcedores do time pintados na cor
 * do time (com 1 voto o lugar já é pintado), mais as 3 cidades com mais torcida (🥇🥈🥉). Toque em "Abrir ›" leva ao Mapa completo.
 * Os números de votos não aparecem aqui (só lugares). Se o mapa não carregar, o cartão mostra só as cidades.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ComposableMap, Geographies, Geography } from "react-simple-maps";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";

const WORLD_GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const MEDALS = ["🥇", "🥈", "🥉"];

export const normGeo = (s: string) =>
  (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// nomes que o cadastro de votos escreve diferente do mapa-múndi
const ALIAS: Record<string, string> = {
  usa: "united states of america",
  "united states": "united states of america",
  us: "united states of america",
  "czech republic": "czechia",
  "south korea": "south korea",
  korea: "south korea",
  russia: "russia",
  "bosnia and herzegovina": "bosnia and herz",
  "dominican republic": "dominican rep",
  "ivory coast": "cote d ivoire",
  uae: "united arab emirates",
  england: "united kingdom",
  scotland: "united kingdom",
  wales: "united kingdom",
  "northern ireland": "united kingdom",
};

/** Países com voto → mapa nome-do-mapa → voto (para pintar). */
export function votesByGeoName(rows: { region: string; votes: number }[]): Map<string, number> {
  const m = new Map<string, number>();
  for (const r of rows) {
    const key = ALIAS[normGeo(r.region)] ?? normGeo(r.region);
    if (!key || key === "nao informado") continue;
    m.set(key, (m.get(key) ?? 0) + Number(r.votes || 0));
  }
  return m;
}

const SCALE_LOW: [number, number, number] = [0xf7, 0xa3, 0x5c];
const SCALE_HIGH: [number, number, number] = [0x6e, 0x2a, 0x0b];
/** Escala laranja do mapa (aprovada): pouco voto = laranja claro (#F7A35C), muito voto = marrom escuro (#6E2A0B). Sem brilho. */
export function scaleColor(k: number): string {
  const x = Math.max(0, Math.min(1, k));
  const c = SCALE_LOW.map((lo, i) => Math.round(lo + (SCALE_HIGH[i] - lo) * x));
  return `#${c.map((v) => v.toString(16).padStart(2, "0")).join("")}`;
}

/** Intensidade 0.35–1 (com 1 voto o lugar já é pintado). */
export function intensity(votes: number, max: number): number {
  if (votes <= 0 || max <= 0) return 0;
  return Math.min(1, 0.35 + 0.65 * (votes / max));
}

export default function MapaTorcidaCard({ clubName, nickname, accent }: { clubName: string; nickname: string; accent: string }) {
  const { t } = useTranslationApp();
  const navigate = useNavigate();
  const [countries, setCountries] = useState<{ region: string; votes: number }[]>([]);
  const [cities, setCities] = useState<string[]>([]);

  useEffect(() => {
    if (!clubName) return;
    let off = false;
    void (async () => {
      try {
        const [c, ci] = await Promise.all([
          (supabase as any).rpc("get_heatmap_data", { p_club_name: clubName, p_level: "country", p_filter_value: null }),
          (supabase as any).rpc("get_heatmap_data", { p_club_name: clubName, p_level: "city", p_filter_value: null }),
        ]);
        if (off) return;
        const cr = Array.isArray(c?.data) ? (c.data as any[]) : [];
        const cir = Array.isArray(ci?.data) ? (ci.data as any[]) : [];
        setCountries(cr.map((r) => ({ region: String(r.region ?? ""), votes: Number(r.votes ?? 0) })));
        setCities(
          cir
            .filter((r) => r.region && !/^n[aã]o informado$/i.test(String(r.region)))
            .sort((a, b) => Number(b.votes) - Number(a.votes))
            .slice(0, 3)
            .map((r) => String(r.region)),
        );
      } catch {
        /* sem dados: o cartão fica só com o convite para abrir o mapa */
      }
    })();
    return () => {
      off = true;
    };
  }, [clubName]);

  const byGeo = useMemo(() => votesByGeoName(countries), [countries]);
  const max = useMemo(() => Math.max(0, ...[...byGeo.values()]), [byGeo]);

  return (
    <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4" data-testid="mapa-torcida-card">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 text-lg font-black uppercase">📍 {t("painel.map_title")}</h2>
        <button onClick={() => navigate("/mapa-calor")} className="text-base font-semibold" style={{ color: "#FF5500" }} data-testid="map-open">
          {t("painel.open")} ›
        </button>
      </div>
      <p className="mt-1 text-base text-white/65">{t("painel.map_sub", { club: nickname })}</p>

      <div className="mt-3 overflow-hidden rounded-3xl bg-black" style={{ aspectRatio: "2 / 1" }} data-testid="mini-map">
        <ComposableMap projection="geoEqualEarth" projectionConfig={{ scale: 150 }} width={800} height={400} style={{ width: "100%", height: "100%" }}>
          <Geographies geography={WORLD_GEO_URL}>
            {({ geographies }: any) =>
              geographies.map((geo: any) => {
                const votes = byGeo.get(normGeo(geo.properties?.name)) ?? 0;
                const k = intensity(votes, max);
                return (
                  <Geography
                    key={geo.rsmKey}
                    geography={geo}
                    style={{
                      default: { fill: k > 0 ? scaleColor((k - 0.35) / 0.65) : "#26262b", stroke: "#5a5a62", strokeWidth: 0.4, outline: "none" },
                      hover: { fill: k > 0 ? scaleColor((k - 0.35) / 0.65) : "#26262b", stroke: "#8a8a92", strokeWidth: 0.6, outline: "none" },
                      pressed: { outline: "none" },
                    }}
                  />
                );
              })
            }
          </Geographies>
        </ComposableMap>
      </div>

      {cities.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-2" data-testid="top-cities">
          {cities.map((c, i) => (
            <div key={c} className="min-w-0 rounded-2xl border border-white/10 bg-black/60 px-2 py-3 text-center text-sm">
              <span className="mr-1">{MEDALS[i]}</span>
              <span className="break-words">{c}</span>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
