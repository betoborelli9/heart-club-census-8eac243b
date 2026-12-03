/**
 * [CAMINHO]: src/components/mapa/QuemManda.tsx
 * [MÓDULO]: "👑 Quem manda no mundo?" (visual novo) — o time MAIS VOTADO de cada lugar, com escudo, do mundo até o bairro.
 *  Mundo (continentes + mapa-múndi pintado) → continente (países) → país (estados) → estado (cidades) → cidade (bairros).
 *  - Cada lugar leva a cor oficial do time que manda (cadastro do clube). Empate = faixas com as cores dos times empatados.
 *  - O torcedor vê % (ou "bandeira fincada" quando há poucos votos); a quantidade só aparece para admin/master ou depois de 10.000 votos.
 *  - Só LEITURA (função do banco get_dominant_clubs): não grava nada. Toque num escudo para ver o mapa de calor daquele time.
 */
import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, ChevronRight, Loader2 } from "lucide-react";
import { ComposableMap, Geographies, Geography } from "react-simple-maps";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import { ClubLogo } from "@/components/ClubLogo";
import { countryNameToIso2 } from "@/lib/country-iso";
import { HEART_ORANGE } from "@/lib/entry-accent";
import {
  continentRegions,
  countriesOf,
  groupRegions,
  mergeRegions,
  normKey,
  shareLabel,
  worldClubs,
  type ClubShare,
  type ContinentId,
  type DomRow,
  type Region,
} from "@/lib/quem-manda";
import { useClubInfos, type ClubInfo } from "./useClubInfos";

const WORLD_GEO_URL = "https://cdn.jsdelivr.net/npm/world-atlas@2/countries-110m.json";
const BR_STATES_URL = "https://raw.githubusercontent.com/codeforgermany/click_that_hood/main/public/data/brazil-states.geojson";
const NO_VOTES = "#1c1c21";

// nomes do mapa-múndi que o dicionário de países não acha sozinho
const ATLAS_ALIAS: Record<string, string> = {
  "dem rep congo": "CD",
  congo: "CG",
  "central african rep": "CF",
  "eq guinea": "GQ",
  "s sudan": "SS",
  "bosnia and herz": "BA",
  "dominican rep": "DO",
  "w sahara": "EH",
  "cote d ivoire": "CI",
  eswatini: "SZ",
  macedonia: "MK",
  "solomon is": "SB",
  "falkland is": "FK",
  "fr s antarctic lands": "TF",
  "timor leste": "TL",
  kosovo: "XK",
  "n cyprus": "CY",
};
const geoIso2 = (name: string) => ATLAS_ALIAS[normKey(name)] ?? countryNameToIso2(name);

// enquadramento do mapa por continente (projeção Equal Earth, tela 800×460)
const VIEWS: Record<string, { center: [number, number]; scale: number }> = {
  world: { center: [8, 6], scale: 152 },
  south_america: { center: [-60, -15], scale: 360 },
  north_america: { center: [-96, 38], scale: 280 },
  europe: { center: [14, 52], scale: 700 },
  africa: { center: [20, 0], scale: 310 },
  asia: { center: [92, 30], scale: 270 },
  oceania: { center: [148, -24], scale: 380 },
};

type Crumb = { level: "continent" | "country" | "state" | "city"; label: string; value: string };

const accentOf = (infos: Record<string, ClubInfo>, club: string) => infos[club]?.palette.accent ?? HEART_ORANGE;

export default function QuemManda({
  onClose,
  onPickClub,
  heartClubName,
}: {
  onClose: () => void;
  onPickClub: (club: string) => void;
  heartClubName?: string | null;
}) {
  const { t, language } = useTranslationApp();
  const showNumbers = useVoteNumbers();
  const [countryRows, setCountryRows] = useState<DomRow[] | null>(null);
  const [deepRows, setDeepRows] = useState<DomRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [trail, setTrail] = useState<Crumb[]>([]);

  const rpc = async (level: string, filter: string | null): Promise<DomRow[]> => {
    const { data, error } = await (supabase as any).rpc("get_dominant_clubs", { p_level: level, p_filter: filter, p_limit: 12 });
    if (error) throw error;
    return Array.isArray(data) ? (data as DomRow[]) : [];
  };

  // 1) o mundo: um país por linha (serve também para os continentes)
  useEffect(() => {
    let off = false;
    setFailed(false);
    void rpc("country", null)
      .then((r) => !off && setCountryRows(r))
      .catch(() => !off && (setFailed(true), setCountryRows([])));
    return () => {
      off = true;
    };
  }, []);

  const last = trail[trail.length - 1];
  const deepLevel = last?.level === "country" ? "state" : last?.level === "state" ? "city" : last?.level === "city" ? "neighborhood" : null;

  // 2) dentro do país / estado / cidade
  useEffect(() => {
    if (!deepLevel || !last) {
      setDeepRows(null);
      return;
    }
    let off = false;
    setDeepRows(null);
    void rpc(deepLevel, last.value)
      .then((r) => !off && setDeepRows(r))
      .catch(() => !off && (setFailed(true), setDeepRows([])));
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [deepLevel, last?.value]);

  const countries = useMemo(() => groupRegions(countryRows ?? []), [countryRows]);
  const continents = useMemo(() => continentRegions(countries), [countries]);
  const deep = useMemo(() => groupRegions(deepRows ?? []), [deepRows]);

  const continentId = trail.find((c) => c.level === "continent")?.value as ContinentId | undefined;
  const view: "world" | "continent" | "country" | "state" | "city" = !last ? "world" : last.level;

  // quem aparece nos cartões agora
  const tiles: Region[] = useMemo(() => {
    if (view === "world") return continents;
    if (view === "continent" && continentId) return countriesOf(continentId, countries);
    return deep;
  }, [view, continents, continentId, countries, deep]);

  // o "dono" do lugar em que estamos (para o destaque do alto)
  const current: Region | null = useMemo(() => {
    if (view === "world") return countries.length ? mergeRegions("world", countries) : null;
    if (view === "continent" && continentId) return continents.find((c) => c.id === continentId) ?? null;
    if (view === "country") return countries.find((c) => c.region === last?.value) ?? null;
    return deep.length ? mergeRegions(last?.label ?? "", deep) : null;
  }, [view, countries, continents, continentId, deep, last]);

  const heroClubs: ClubShare[] = useMemo(() => {
    if (!current) return [];
    return (view === "world" ? worldClubs(countries) : current.clubs).slice(0, 3);
  }, [current, view, countries]);

  const allNames = useMemo(() => {
    const s = new Set<string>();
    for (const r of [...tiles, ...(current ? [current] : []), ...countries]) for (const c of r.clubs.slice(0, 3)) s.add(c.club);
    return [...s];
  }, [tiles, current, countries]);
  const infos = useClubInfos(allNames);

  const dn = useMemo(() => {
    try {
      return new (Intl as any).DisplayNames([language || "pt"], { type: "region" });
    } catch {
      return null;
    }
  }, [language]);
  const countryLabel = (region: string) => {
    const iso = countryNameToIso2(region);
    return (iso && dn?.of(iso)) || region;
  };
  const placeLabel = (r: Region, level = view): string =>
    level === "world" ? t(`quem_manda.continent_${(r as any).id}`) : level === "continent" ? countryLabel(r.region) : r.region;
  const currentLabel = last ? last.label : t("quem_manda.world");

  const drill = (r: Region) => {
    if (view === "world") {
      const id = (r as any).id as ContinentId;
      setTrail([{ level: "continent", label: t(`quem_manda.continent_${id}`), value: id }]);
    } else if (view === "continent") {
      setTrail((p) => [...p, { level: "country", label: countryLabel(r.region), value: r.region }]);
    } else if (view === "country") {
      setTrail((p) => [...p, { level: "state", label: r.region, value: r.region }]);
    } else if (view === "state") {
      setTrail((p) => [...p, { level: "city", label: r.region, value: r.region }]);
    }
  };
  // toque num país do mapa-múndi: já entra no continente e no país
  const drillCountry = (region: Region) => {
    const iso = countryNameToIso2(region.region);
    const cont = continents.find((c) => countriesOf(c.id, countries).some((x) => x.region === region.region));
    if (!cont || !iso) return;
    setTrail([
      { level: "continent", label: t(`quem_manda.continent_${cont.id}`), value: cont.id },
      { level: "country", label: countryLabel(region.region), value: region.region },
    ]);
  };
  const goCrumb = (i: number) => setTrail((p) => p.slice(0, i + 1));

  const loading = countryRows === null || (!!deepLevel && deepRows === null);
  const canDrill = view !== "city";
  const tilesTitle =
    view === "world"
      ? t("quem_manda.continents")
      : view === "continent"
        ? t("quem_manda.countries_in", { place: currentLabel })
        : view === "country"
          ? t("quem_manda.states_in", { place: currentLabel })
          : view === "state"
            ? t("quem_manda.cities_in", { place: currentLabel })
            : t("quem_manda.hoods_in", { place: currentLabel });

  const shareText = (r: Region, c: ClubShare) => {
    const pct = shareLabel(r, c);
    if (showNumbers) return `${c.votes} ${t("quem_manda.votes_word")}${pct ? ` · ${pct}` : ""}`;
    return pct ?? t("quem_manda.flag");
  };

  return (
    <section className="space-y-4" data-testid="quem-manda">
      {/* cabeçalho */}
      <div className="relative overflow-hidden rounded-[28px] border border-white/10 p-5" style={{ background: "radial-gradient(120% 140% at 0% 0%, #3a1d0a 0%, #14100d 55%, #0a0a0a 100%)" }}>
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[10px] font-black uppercase tracking-[0.22em]" style={{ color: HEART_ORANGE }}>👑 {t("quem_manda.kicker")}</p>
            <h2 className="mt-1 text-2xl font-black uppercase leading-tight text-white sm:text-3xl">{t("quem_manda.title")}</h2>
            <p className="mt-1 max-w-xl text-sm text-white/65">{t("quem_manda.subtitle")}</p>
          </div>
          <button
            onClick={onClose}
            className="flex h-10 shrink-0 items-center gap-1.5 rounded-xl border border-white/15 bg-white/5 px-3 text-[11px] font-black uppercase tracking-wider text-white/80 hover:bg-white/10"
            data-testid="qm-close"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("quem_manda.back")}
          </button>
        </div>

        {/* caminho: Mundo › Continente › País … */}
        <nav className="mt-4 flex flex-wrap items-center gap-1 text-[11px] font-black uppercase tracking-wider" aria-label="caminho" data-testid="qm-crumbs">
          <button onClick={() => setTrail([])} className={trail.length ? "text-white/60 hover:text-white" : "text-white"}>🌍 {t("quem_manda.world")}</button>
          {trail.map((c, i) => (
            <span key={`${c.level}-${c.value}`} className="flex items-center gap-1">
              <ChevronRight className="h-3 w-3 text-white/30" />
              <button onClick={() => goCrumb(i)} className={i === trail.length - 1 ? "text-white" : "text-white/60 hover:text-white"}>{c.label}</button>
            </span>
          ))}
        </nav>
      </div>

      {loading && (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-black/40 py-10 text-sm text-white/60" data-testid="qm-loading">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("quem_manda.loading")}
        </div>
      )}

      {!loading && failed && (
        <div className="rounded-2xl border border-white/10 bg-black/40 p-6 text-center text-sm text-white/70" data-testid="qm-error">{t("quem_manda.error")}</div>
      )}

      {!loading && !failed && (
        <>
          {/* o dono do lugar */}
          {current && heroClubs.length > 0 && (
            <Hero
              title={view === "world" ? t("quem_manda.hero_world") : t("quem_manda.hero_place", { place: currentLabel })}
              region={current}
              clubs={heroClubs}
              infos={infos}
              heartClubName={heartClubName}
              shareText={shareText}
              onPick={onPickClub}
              pickLabel={(club) => t("quem_manda.see_on_map", { club })}
              tieLabel={t("quem_manda.tie")}
            />
          )}

          {/* mapa pintado com a cor de quem manda */}
          {(view === "world" || view === "continent" || (view === "country" && normKey(last?.value ?? "") === "brazil")) && (
            <DominanceMap
              mode={view === "country" ? "brazil" : "world"}
              viewKey={view === "continent" ? continentId ?? "world" : view === "country" ? "brazil" : "world"}
              countries={countries}
              states={view === "country" ? deep : []}
              infos={infos}
              onCountry={drillCountry}
              onState={(r) => setTrail((p) => [...p, { level: "state", label: r.region, value: r.region }])}
              tieLabel={t("quem_manda.tie")}
              noVotesLabel={t("quem_manda.no_votes")}
              countryLabel={countryLabel}
            />
          )}

          {/* cartões do nível */}
          {tiles.length > 0 ? (
            <div>
              <h3 className="mb-2 px-1 text-[11px] font-black uppercase tracking-[0.18em] text-white/55">{tilesTitle}</h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3" data-testid="qm-tiles">
                {tiles.map((r) => (
                  <Tile
                    key={r.key}
                    region={r}
                    label={placeLabel(r)}
                    infos={infos}
                    heartClubName={heartClubName}
                    shareText={shareText}
                    tieLabel={t("quem_manda.tie")}
                    othersLabel={(n) => t("quem_manda.others", { n })}
                    onOpen={canDrill ? () => drill(r) : undefined}
                    onPick={onPickClub}
                  />
                ))}
              </div>
            </div>
          ) : (
            <div className="rounded-2xl border border-dashed border-white/15 bg-black/30 p-6 text-center" data-testid="qm-empty">
              <p className="text-2xl">🚩</p>
              <p className="mt-1 text-sm text-white/75">{t("quem_manda.empty")}</p>
            </div>
          )}

          <p className="px-1 text-[11px] leading-snug text-white/40">{t("quem_manda.note")}</p>
        </>
      )}
    </section>
  );
}

/* ───────────────────────── peças ───────────────────────── */

function Crest({ club, info, size, crown, ring }: { club: string; info?: ClubInfo; size: number; crown?: boolean; ring?: boolean }) {
  const accent = info?.palette.accent ?? HEART_ORANGE;
  return (
    <span className="relative inline-flex shrink-0 items-center justify-center rounded-full bg-white" style={{ width: size, height: size, boxShadow: ring ? `0 0 0 3px ${accent}, 0 6px 22px ${accent}66` : "0 2px 8px rgba(0,0,0,0.5)" }}>
      <span className="flex items-center justify-center overflow-hidden rounded-full" style={{ width: size * 0.78, height: size * 0.78 }}>
        <ClubLogo src={info?.crest} alt={club} clubName={club} size="lg" className="!h-full !w-full object-contain" />
      </span>
      {crown && (
        <span className="absolute left-1/2 -translate-x-1/2 drop-shadow" style={{ top: -size * 0.34, fontSize: size * 0.42 }} aria-hidden>
          👑
        </span>
      )}
    </span>
  );
}

function Hero({
  title,
  region,
  clubs,
  infos,
  heartClubName,
  shareText,
  onPick,
  pickLabel,
  tieLabel,
}: {
  title: string;
  region: Region;
  clubs: ClubShare[];
  infos: Record<string, ClubInfo>;
  heartClubName?: string | null;
  shareText: (r: Region, c: ClubShare) => string;
  onPick: (club: string) => void;
  pickLabel: (club: string) => string;
  tieLabel: string;
}) {
  const [first, ...rest] = clubs;
  const accent = accentOf(infos, first.club);
  const tiedWithFirst = clubs.filter((c) => c.votes === first.votes);
  const tie = tiedWithFirst.length > 1;
  const shown = tie ? tiedWithFirst : [first];
  const others = clubs.filter((c) => !shown.includes(c));
  void rest;
  return (
    <div className="relative overflow-hidden rounded-[28px] border p-5" style={{ borderColor: `${accent}88`, background: `radial-gradient(110% 130% at 50% 0%, ${accent}33 0%, #101013 62%, #0a0a0a 100%)` }} data-testid="qm-hero">
      <p className="text-center text-[11px] font-black uppercase tracking-[0.2em] text-white/60">{title}</p>
      <div className="mt-6 flex flex-wrap items-end justify-center gap-5">
        {shown.map((c) => (
          <button key={c.club} onClick={() => onPick(c.club)} className="group flex max-w-[44%] flex-col items-center text-center sm:max-w-none" title={pickLabel(c.club)} data-testid={`qm-hero-${c.club}`}>
            <Crest club={c.club} info={infos[c.club]} size={shown.length > 1 ? 84 : 112} crown ring />
            <span className="mt-3 text-lg font-black uppercase leading-tight text-white group-hover:underline sm:text-xl">
              {c.club} {c.club === heartClubName && "❤️"}
            </span>
            <span className="mt-0.5 text-sm font-extrabold" style={{ color: accent }}>{shareText(region, c)}</span>
          </button>
        ))}
      </div>
      {tie && <p className="mt-3 text-center text-[11px] font-black uppercase tracking-[0.2em] text-white/70">⚔️ {tieLabel}</p>}
      {others.length > 0 && (
        <div className="mt-5 flex items-center justify-center gap-6 border-t border-white/10 pt-4">
          {others.map((c, i) => (
            <button key={c.club} onClick={() => onPick(c.club)} className="flex items-center gap-2 text-left" title={pickLabel(c.club)}>
              <span className="text-[11px] font-black text-white/45">{i + 2 + (tie ? shown.length - 1 : 0)}º</span>
              <Crest club={c.club} info={infos[c.club]} size={36} />
              <span className="min-w-0">
                <span className="block max-w-[96px] truncate text-xs font-black uppercase text-white/85">{c.club}</span>
                <span className="block text-[11px] font-bold text-white/55">{shareText(region, c)}</span>
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Tile({
  region,
  label,
  infos,
  heartClubName,
  shareText,
  tieLabel,
  othersLabel,
  onOpen,
  onPick,
}: {
  region: Region;
  label: string;
  infos: Record<string, ClubInfo>;
  heartClubName?: string | null;
  shareText: (r: Region, c: ClubShare) => string;
  tieLabel: string;
  othersLabel: (n: number) => string;
  onOpen?: () => void;
  onPick: (club: string) => void;
}) {
  const leaders = region.clubs.filter((c) => region.leaders.includes(c.club)).slice(0, 3);
  const lead = leaders[0];
  if (!lead) return null;
  const accent = accentOf(infos, lead.club);
  const runners = region.clubs.filter((c) => !region.leaders.includes(c.club)).slice(0, 2);
  const extra = Math.max(0, region.clubs.length - leaders.length - runners.length);
  const mine = !!heartClubName && region.leaders.includes(heartClubName);
  return (
    <div
      className="relative overflow-hidden rounded-2xl border p-3.5"
      style={{ borderColor: `${accent}66`, background: `linear-gradient(135deg, ${accent}2e 0%, #121215 58%, #0c0c0e 100%)` }}
      data-testid="qm-tile"
    >
      <div className="flex items-center gap-3">
        <div className="relative flex shrink-0 items-center" style={{ width: 56 + (leaders.length - 1) * 30 }}>
          {leaders.map((c, i) => (
            <span key={c.club} className="absolute" style={{ left: i * 30, zIndex: 10 - i }}>
              <button onClick={() => onPick(c.club)} aria-label={c.club}>
                <Crest club={c.club} info={infos[c.club]} size={56} crown={i === 0 && !region.tie} ring />
              </button>
            </span>
          ))}
          <span className="invisible block h-14" />
        </div>
        <button onClick={onOpen} disabled={!onOpen} className="min-w-0 flex-1 text-left" data-testid="qm-tile-open">
          <p className="truncate text-[10px] font-black uppercase tracking-[0.18em] text-white/50">{label}</p>
          <p className="truncate text-base font-black uppercase leading-tight text-white">
            {region.tie ? `⚔️ ${leaders.map((c) => c.club).join(" × ")}` : lead.club} {mine && "❤️"}
          </p>
          <p className="text-sm font-extrabold" style={{ color: accent }}>
            {region.tie ? tieLabel : shareText(region, lead)}
          </p>
        </button>
        {onOpen && <ChevronRight className="h-4 w-4 shrink-0 text-white/35" />}
      </div>

      {/* barra de quem divide o lugar */}
      <div className="mt-3 flex h-1.5 w-full gap-[2px] overflow-hidden rounded-full bg-white/5" aria-hidden>
        {region.clubs.slice(0, 5).map((c) => (
          <span key={c.club} style={{ width: `${Math.max(c.share * 100, 2)}%`, backgroundColor: accentOf(infos, c.club) }} />
        ))}
      </div>

      {(runners.length > 0 || extra > 0) && (
        <div className="mt-2.5 flex items-center gap-3">
          {runners.map((c) => (
            <button key={c.club} onClick={() => onPick(c.club)} className="flex min-w-0 items-center gap-1.5" aria-label={c.club}>
              <Crest club={c.club} info={infos[c.club]} size={26} />
              <span className="truncate text-[11px] font-bold text-white/65">{shareLabel(region, c) ?? ""}</span>
            </button>
          ))}
          {extra > 0 && <span className="ml-auto text-[11px] font-bold text-white/40">{othersLabel(extra)}</span>}
        </div>
      )}
    </div>
  );
}

/** Mapa pintado com a cor de quem manda em cada lugar; escudo no lugar; empate em faixas. */
function DominanceMap({
  mode,
  viewKey,
  countries,
  states,
  infos,
  onCountry,
  onState,
  tieLabel,
  noVotesLabel,
  countryLabel,
}: {
  mode: "world" | "brazil";
  viewKey: string;
  countries: Region[];
  states: Region[];
  infos: Record<string, ClubInfo>;
  onCountry: (r: Region) => void;
  onState: (r: Region) => void;
  tieLabel: string;
  noVotesLabel: string;
  countryLabel: (region: string) => string;
}) {
  const byIso = useMemo(() => {
    const m = new Map<string, Region>();
    for (const c of countries) {
      const iso = countryNameToIso2(c.region);
      if (iso) m.set(iso, c);
    }
    return m;
  }, [countries]);
  const byState = useMemo(() => new Map(states.map((s) => [s.key, s])), [states]);

  const lookup = (name: string): Region | undefined => (mode === "brazil" ? byState.get(normKey(name)) : byIso.get(geoIso2(name) ?? "~"));

  const patternFor = (r: Region) => `qm-tie-${r.leaders.map((l) => normKey(l).replace(/ /g, "_")).join("-")}`;
  const tiePatterns = useMemo(() => {
    const seen = new Map<string, string[]>();
    for (const r of [...byIso.values(), ...byState.values()]) if (r.tie) seen.set(patternFor(r), r.leaders.slice(0, 3).map((l) => accentOf(infos, l)));
    return [...seen.entries()];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [byIso, byState, infos]);

  const fillOf = (r?: Region) => {
    if (!r || !r.leaders.length) return NO_VOTES;
    return r.tie ? `url(#${patternFor(r)})` : accentOf(infos, r.leaders[0]);
  };

  const cfg = mode === "brazil" ? { center: [-53, -14] as [number, number], scale: 640, proj: "geoMercator" } : { ...VIEWS[viewKey] ?? VIEWS.world, proj: "geoEqualEarth" };
  const crestR = mode === "brazil" ? 17 : viewKey === "world" ? 11 : 17;

  return (
    <div className="overflow-hidden rounded-[28px] border border-white/10 bg-[#08080a] p-2" data-testid="qm-map">
      <ComposableMap
        key={`${mode}-${viewKey}`}
        projection={cfg.proj as any}
        projectionConfig={{ center: cfg.center, scale: cfg.scale } as any}
        width={800}
        height={mode === "brazil" ? 560 : 440}
        style={{ width: "100%", height: "auto", display: "block" }}
      >
        <defs>
          {tiePatterns.map(([id, colors]) => (
            <pattern key={id} id={id} width={colors.length * 5} height={colors.length * 5} patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              {colors.map((c, i) => (
                <rect key={i} x={i * 5} y={0} width={5} height={colors.length * 5} fill={c} />
              ))}
            </pattern>
          ))}
        </defs>
        <Geographies geography={mode === "brazil" ? BR_STATES_URL : WORLD_GEO_URL}>
          {({ geographies, path }: any) => {
            const list = geographies.filter((g: any) => (g.properties?.name ?? "") !== "Antarctica");
            const crests: JSX.Element[] = [];
            const shapes = list.map((geo: any, i: number) => {
              const name: string = geo.properties?.name ?? geo.properties?.NAME ?? "";
              const r = lookup(name);
              const clickable = !!r && (mode === "world" || mode === "brazil");
              if (r && r.leaders.length) {
                const [cx, cy] = path.centroid(geo);
                if (Number.isFinite(cx) && Number.isFinite(cy)) {
                  const first = r.leaders[0];
                  const info = infos[first];
                  crests.push(
                    <g key={`c-${i}`} transform={`translate(${cx},${cy})`} style={{ pointerEvents: "none" }}>
                      <circle r={crestR + 2} fill={accentOf(infos, first)} opacity={0.95} />
                      <circle r={crestR} fill="#fff" />
                      {info?.crest ? <image href={info.crest} x={-crestR * 0.78} y={-crestR * 0.78} width={crestR * 1.56} height={crestR * 1.56} preserveAspectRatio="xMidYMid meet" /> : (
                        <text textAnchor="middle" dominantBaseline="central" fontSize={crestR * 0.9} fontWeight={900} fill="#111">{first.slice(0, 2).toUpperCase()}</text>
                      )}
                    </g>,
                  );
                }
              }
              return (
                <Geography
                  key={geo.rsmKey ?? i}
                  geography={geo}
                  fill={fillOf(r)}
                  stroke="#0a0a0a"
                  strokeWidth={0.6}
                  onClick={() => {
                    if (!r) return;
                    if (mode === "brazil") onState(r);
                    else onCountry(r);
                  }}
                  style={{
                    default: { outline: "none", opacity: r ? 0.95 : 1 },
                    hover: { outline: "none", opacity: 1, filter: clickable ? "brightness(1.25)" : undefined, cursor: clickable ? "pointer" : "default" },
                    pressed: { outline: "none" },
                  }}
                >
                  <title>{r ? `${mode === "world" ? countryLabel(r.region) : r.region} — ${r.tie ? tieLabel : r.leaders[0]}` : name}</title>
                </Geography>
              );
            });
            return (
              <>
                {shapes}
                {crests}
              </>
            );
          }}
        </Geographies>
      </ComposableMap>
      <div className="flex flex-wrap items-center justify-center gap-4 px-2 pb-2 pt-1 text-[10px] font-bold uppercase tracking-wider text-white/45">
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: NO_VOTES, outline: "1px solid #333" }} />{noVotesLabel}</span>
        <span className="flex items-center gap-1.5"><i className="inline-block h-3 w-3 rounded-sm" style={{ background: "repeating-linear-gradient(45deg,#FF5500 0 3px,#fff 3px 6px)" }} />{tieLabel}</span>
      </div>
    </div>
  );
}
