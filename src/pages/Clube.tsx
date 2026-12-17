/**
 * [CAMINHO]: src/pages/Clube.tsx
 * [MÓDULO]: PÁGINA DO CLUBE (mockup aprovado, tela 06) — temporada completa de qualquer time de qualquer campeonato.
 * Topo na cor do clube com as 3 listras: voltar · "Seu clube do coração" (ou "Ir para o meu clube") · busca → escudo, nome,
 * competição e estádio → Pontos, Jogos, Vitórias, Empates, Derrotas, Saldo → forma recente e "Aproveitamento N%".
 * Abas: Jogos (próximo jogo em destaque + "TEMPORADA" com Todos/Próximos/Jogados) · Tabela · Chances · Play-off (quando
 * existe) · Simular · Elenco. "Ficha do clube" embaixo dos jogos no celular e na coluna da direita no computador.
 * Dados como antes: club-season (nosso banco), atualização sozinha só com jogo ao vivo, cores do cadastro do clube.
 */
import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router-dom";
import { ArrowLeft, Heart, Search } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useClubTheme } from "@/hooks/useClubTheme";
import { ClubLogo } from "@/components/ClubLogo";
import ClubSquad from "@/components/clube/ClubSquad";
import ClubChances from "@/components/clube/ClubChances";
import ClubSimulator from "@/components/clube/ClubSimulator";
import ClubFicha, { type FichaRow } from "@/components/clube/ClubFicha";
import { ClubSearchSheet } from "@/components/hc/ClubSearchSheet";
import { TeamStripes } from "@/components/TeamHeroBanner";
import GameLine from "@/components/jogos/GameLine";
import { pickMainCompetition } from "@/lib/main-competition";
import { crestPlateBg, teamPalette } from "@/lib/team-palette";
import { keepMenuInView } from "@/lib/keep-menu-in-view";
import { clubDisplayName } from "@/lib/display-names";
import { leagueTitle } from "@/components/inicio/TabelaCard";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import ClubPlayoff from "@/components/clube/ClubPlayoff";
import ClubTable, { CompetitionChips } from "@/components/clube/tabela/ClubTable";
import { useClubTables } from "@/hooks/useClubTables";
import { useLeaguePrognosis } from "@/hooks/useLeaguePrognosis";
import { leagueHasPlayoff } from "@/lib/playoff-view";
import type { DayGame } from "@/hooks/useDayGames";
import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";

type Game = {
  id: number;
  date: string;
  st: string;
  r: string | null;
  h: number;
  hn: string;
  hl: string | null;
  a: number;
  an: string;
  al: string | null;
  gh: number | null;
  ga: number | null;
  v?: string | null;
  el?: number | null;
  ex?: number | null;
  upd?: string;
};
type Summary = { played: number; win: number; draw: number; lose: number; goalsFor: number; goalsAgainst: number; goalsDiff: number; points: number; pct: number; form: ("V" | "E" | "D")[] };
type Payload = {
  team: { id: number; name: string; logo: string | null };
  league: { id: number; season: number; name?: string; logo?: string; country?: string };
  summary: Summary;
  /** Projeção ao vivo (quando o clube está jogando agora): conta o placar de agora como se fosse o final. */
  liveSummary?: Summary | null;
  games: Game[];
};
type Tab = "jogos" | "tabela" | "chances" | "simular" | "elenco" | "playoff";
const TABS: Tab[] = ["jogos", "tabela", "chances", "simular", "elenco", "playoff"];

const LIVE = new Set(["1H", "2H", "ET", "LIVE"]);
const BREAK = new Set(["HT", "BT"]);
const DONE = new Set(["FT", "AET", "PEN"]);
const HEX = /^#[0-9a-fA-F]{6}$/;
const HC_ORANGE_TEXT = "#FF8A3D";

/** "Regular Season - 33" → "R33" (só quando há " - número"); fases ("Round of 16") ficam como texto curto. */
export function roundLabel(r: string | null | undefined): string {
  if (!r) return "";
  const m = r.match(/-\s*(\d+)\s*$/);
  if (m) return `R${m[1]}`;
  return r.length > 14 ? `${r.slice(0, 13)}…` : r;
}

/** Resultado do ponto de vista do time: V / E / D (ou null se não terminou). */
export function resultFor(g: Game, teamId: number): "V" | "E" | "D" | null {
  if (!DONE.has(g.st) || g.gh == null || g.ga == null) return null;
  const mine = g.h === teamId ? g.gh : g.ga;
  const other = g.h === teamId ? g.ga : g.gh;
  return mine > other ? "V" : mine === other ? "E" : "D";
}

/** "Goiano - 1" → { name: "Goiano", division: 1 }; "Serie B" → { name: "Serie B", division: null } */
export function leagueParts(name?: string | null): { name: string; division: number | null } {
  const raw = String(name ?? "").trim();
  const m = raw.match(/\s*-\s*(\d+)$/);
  return { name: leagueTitle(raw), division: m ? Number(m[1]) : null };
}

/** Jogo do club-season no formato da linha de jogo do design novo. */
function toDayGame(g: Game, league: Payload["league"], now: number): DayGame {
  return {
    fixture_id: g.id,
    league_id: league.id,
    league_name: league.name ?? null,
    league_logo: league.logo ?? null,
    country: league.country ?? null,
    season: league.season,
    round: g.r,
    kickoff: g.date,
    status: g.st,
    elapsed: g.el ?? null,
    extra: g.ex ?? null,
    home_id: g.h,
    home_name: g.hn,
    home_logo: g.hl,
    away_id: g.a,
    away_name: g.an,
    away_logo: g.al,
    goals_home: g.gh,
    goals_away: g.ga,
    updated_at: g.upd ?? new Date(now).toISOString(),
  };
}

/** Tela de computador (≥ 1024 px, o "lg" do Tailwind): só nela a aba Jogos busca as chances para a coluna da direita. */
function useIsDesktop() {
  const q = "(min-width: 1024px)";
  const [is, setIs] = useState(() => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(q).matches);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const m = window.matchMedia(q);
    const on = () => setIs(m.matches);
    m.addEventListener?.("change", on);
    return () => m.removeEventListener?.("change", on);
  }, []);
  return is;
}

const RES_STYLE: Record<"V" | "E" | "D", string> = { V: "bg-hc-orange text-black", E: "bg-hc-muted text-black", D: "border border-white/30 bg-hc-surface-4 text-white" };

const Clube = () => {
  const navigate = useNavigate();
  const { teamId: teamParam } = useParams();
  const [sp] = useSearchParams();
  const { t, language } = useTranslationApp();
  const teamId = Number(teamParam);
  const leagueId = Number(sp.get("liga"));
  const season = Number(sp.get("temp"));

  const [data, setData] = useState<Payload | null>(null);
  const [error, setError] = useState(false);
  const [filter, setFilter] = useState<"all" | "done" | "next" | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [tab, setTab] = useState<Tab>(TABS.find((k) => k === sp.get("aba")) ?? "jogos");
  const [now, setNow] = useState(() => Date.now());
  // Trocar de aba (Jogos, Chances, Simular, Elenco) também começa no topo, como qualquer página
  // trocar de aba não sobe a página (antes voltava ao topo e dava um tranco): ver keepMenuInView
  const selectTab = (k: Tab) => {
    setTab(k);
    keepMenuInView(document.querySelector('[data-testid="club-tabs"]'));
  };
  const viewed = useViewedClubOptional();
  const isDesktop = useIsDesktop();
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchMsg, setSearchMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (![teamId, leagueId, season].every((n) => Number.isInteger(n) && n > 0)) {
      setError(true);
      return;
    }
    const { data: res, error: err } = await supabase.functions.invoke("club-season", { body: { teamId, leagueId, season } });
    if (err || !res || (res as any).error) {
      setError(true);
      return;
    }
    setError(false);
    setData(res as Payload);
  }, [teamId, leagueId, season]);

  useEffect(() => {
    setData(null);
    setFilter(null);
    setExpanded(false);
    void load();
  }, [load]);

  // Atualiza sozinho (placar e minutos) só enquanto o time tem jogo rolando e a aba está visível
  const hasLive = !!data?.games.some((g) => LIVE.has(g.st) || BREAK.has(g.st));
  useEffect(() => {
    if (!hasLive) return;
    const clock = setInterval(() => setNow(Date.now()), 15_000);
    const poll = setInterval(() => {
      if (!document.hidden) void load();
    }, 20_000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [hasLive, load]);

  // Cores e ficha do clube (cadastro por id; sem cor no cadastro, pelo nome)
  const nameTheme = useClubTheme(data?.team.name);
  const [club, setClub] = useState<FichaRow | null>(null);
  const [clubLoading, setClubLoading] = useState(true);
  useEffect(() => {
    let alive = true;
    setClub(null);
    setClubLoading(true);
    if (!teamId) return;
    (async () => {
      const { data: row } = await supabase
        .from("clubes_cache")
        .select("cor_primaria, cor_secundaria, cor_terciaria, cor_quarta, apelido, mascote, fundado, cidade, pais, estadio_nome, estadio_capacidade, tem_feminino")
        .eq("api_id", String(teamId))
        .maybeSingle();
      if (!alive) return;
      setClub((row as any) || null);
      setClubLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [teamId]);
  const palette = useMemo(() => {
    const p = teamPalette(club);
    if (p.hasColors) return p;
    const n1 = HEX.test(nameTheme.primaryHex) ? nameTheme.primaryHex : null;
    const n2 = HEX.test(nameTheme.secondaryHex) ? nameTheme.secondaryHex : null;
    return teamPalette(n1 ? { cor_primaria: n1, cor_secundaria: n2 } : null);
  }, [club, nameTheme.primaryHex, nameTheme.secondaryHex]);

  // Competições ativas do clube (para a ficha; mesma fonte da faixa antiga do Início)
  const [comps, setComps] = useState<string[]>([]);
  const teamName = data?.team.name;
  useEffect(() => {
    if (!teamName) return;
    let alive = true;
    void (async () => {
      try {
        const { data: ls } = await supabase.functions.invoke("league-standings", { body: { clubName: teamName, teamId } });
        const list = (((ls as any)?.competitions || []) as any[]).filter((c) => c?.leagueName && c.leagueId !== leagueId).map((c) => compLabel(c.leagueName));
        if (alive) setComps([...new Set(list)]);
      } catch {
        if (alive) setComps([]);
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [teamName, teamId, leagueId]);

  // Campeonato com play-off de acesso em mata-mata (ex.: Série B 2026): a aba PLAY-OFF só aparece quando a disputa existe
  // (a consulta é a mesma da aba Chances, compartilhada; só é feita nos campeonatos com play-off)
  const poLeague = leagueHasPlayoff(leagueId, season);
  const { data: poData } = useLeaguePrognosis<any>(leagueId, season, poLeague) as { data: { groups?: { playoff?: { series?: unknown[] } }[] } | null };
  const hasPlayoffTab = poLeague && !!poData?.groups?.some((g) => g.playoff?.series?.length);
  const games = useMemo(() => data?.games ?? [], [data]);

  // Aba Tabela: competições do clube com a tabela. Começa na competição do endereço; o torcedor troca nos botões
  const tables = useClubTables(data?.team.name, teamId, tab === "tabela");
  const [compPick, setCompPick] = useState<number | null>(null);
  useEffect(() => setCompPick(null), [teamId, leagueId]);
  const tableComp = tables.comps?.find((c) => c.leagueId === compPick) ?? tables.comps?.find((c) => c.leagueId === leagueId) ?? tables.comps?.[0] ?? null;
  const sum = (data?.liveSummary ?? data?.summary) as Summary;
  const nextGame = useMemo(() => games.find((g) => LIVE.has(g.st) || BREAK.has(g.st)) || games.find((g) => g.st === "NS" || g.st === "TBD"), [games]);
  const upcoming = useMemo(
    () => games.filter((g) => !DONE.has(g.st)).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()),
    [games],
  );
  const played = useMemo(
    () => games.filter((g) => DONE.has(g.st)).sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()),
    [games],
  );
  // Filtro padrão (mockup): "Próximos" quando há jogo pela frente; senão "Jogados"
  const activeFilter = filter ?? (upcoming.length ? "next" : played.length ? "done" : "all");
  // "Jogados" mostra só os jogos encerrados (sem o destaque do próximo jogo), como antes
  const showNextCard = !!nextGame && activeFilter !== "done";
  const listed = useMemo(() => {
    const base = activeFilter === "done" ? played : activeFilter === "next" ? upcoming : [...upcoming, ...played];
    return showNextCard ? base.filter((g) => g.id !== nextGame?.id) : base; // o próximo jogo já está em destaque em cima
  }, [activeFilter, upcoming, played, nextGame, showNextCard]);

  // Pesquisar outro clube: abre a página dele no campeonato principal, mantendo a mesma aba
  const openOtherClub = async (c: { name: string; api_id?: number | null }, toHeart = false) => {
    setSearchBusy(true);
    setSearchMsg(null);
    try {
      const { data: ls } = await supabase.functions.invoke("league-standings", { body: c.api_id ? { clubName: c.name, teamId: c.api_id } : { clubName: c.name } });
      const id = (ls as any)?.team?.id;
      const comp = pickMainCompetition(((ls as any)?.competitions || []) as any[]);
      if (!id || !comp) {
        setSearchMsg(t("clube.search_none"));
        return;
      }
      setSearchOpen(false);
      setFilter(null);
      navigate(`/clube/${id}?liga=${comp.leagueId}&temp=${comp.season}&aba=${tab}`, toHeart ? { replace: true } : undefined);
    } catch {
      setSearchMsg(t("clube.search_none"));
    } finally {
      setSearchBusy(false);
    }
  };

  // Botão "Meu clube": só quando o torcedor tem time do coração e está vendo outro clube
  const heartName = viewed?.heartClubName || null;
  const heartId = viewed?.heartClubId || null;
  const norm = (v: string) => v.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
  const viewingHeart = heartId ? heartId === teamId : !!(data && heartName && norm(data.team.name) === norm(heartName));
  const showHeartBtn = !!heartName && !viewingHeart;

  const goBack = () => navigate(-1);
  const lp = leagueParts(data?.league.name);
  const compLabel = (name: string) => {
    const p = leagueParts(name);
    return p.division ? `${p.name} · ${t("clube.division", { n: p.division })}` : p.name;
  };
  const subtitle = data ? [`${lp.name} ${data.league.season}`, lp.division ? t("clube.division", { n: lp.division }) : null].filter(Boolean).join(" · ") : "";
  const fichaComps = data ? [compLabel(data.league.name || ""), ...comps].filter(Boolean) : [];
  const accent = HC_ORANGE_TEXT;
  const onOpenTeam = (id: number, lg: number, se: number | null) => navigate(`/clube/${id}?liga=${lg}&temp=${se ?? season}`);
  const overlay = "rgba(0,0,0,.25)";

  const heroTopBtn = "hc-press grid h-12 w-12 flex-none place-items-center rounded-full";
  const tabInd = useSlidingIndicator<HTMLElement>(tab);
  const tabs = [["jogos", t("clube.tab_games")], ["tabela", t("clube.tab_table")], ["chances", t("clube.tab_chances")], ...(hasPlayoffTab ? [["playoff", t("clube.tab_playoff")]] : []), ["simular", t("clube.tab_sim")], ["elenco", t("clube.tab_squad")]] as [Tab, string][];

  const filterChips = (cls = "") => (
    <div className={cn("flex gap-2", cls)} role="group" aria-label={t("clube.games")}>
      {(["all", "next", "done"] as const).map((k) => (
        <button
          key={k}
          type="button"
          onClick={() => {
            setFilter(k);
            setExpanded(false);
          }}
          aria-pressed={activeFilter === k}
          className={cn("hc-press h-11 rounded-full border px-4 text-[15px] font-semibold", activeFilter === k ? "border-transparent bg-hc-surface-3 text-hc-text" : "border-white/[.08] text-hc-muted")}
          data-testid={`filter-${k}`}
        >
          {t(`clube.f_${k}`)}
        </button>
      ))}
    </div>
  );

  return (
    <div className="min-h-screen overflow-x-hidden bg-hc-bg text-hc-text">
      <style>{`@keyframes hc-blink{0%,100%{opacity:1}50%{opacity:.4}}.hc-blink{animation:hc-blink 1.2s ease-in-out infinite}`}</style>
      <div className="mx-auto max-w-container lg:px-8 lg:pt-8">
        <button type="button" onClick={goBack} className="mb-4 hidden items-center gap-2 text-[17px] font-semibold text-hc-text-2 lg:flex" data-testid="club-back-desktop">
          <ArrowLeft className="h-5 w-5" aria-hidden /> {t("clube.back")}
        </button>

        {/* Topo na cor do clube, com as 3 listras */}
        <header
          className="relative overflow-hidden rounded-b-[36px] px-5 pb-6 lg:rounded-hero lg:px-10 lg:pb-8 lg:pt-10"
          style={{ background: palette.primary, color: palette.onPrimary, paddingTop: "calc(env(safe-area-inset-top) + 20px)" }}
          data-testid="club-hero"
          data-primary={palette.primary}
        >
          <TeamStripes palette={palette} testId="club-hero-stripes" className="h-full w-[46%] opacity-90 lg:w-[34%]" />
          <div className="relative z-10" data-testid="club-hero-inner">
            <div className="mb-5 flex items-center justify-between gap-3 lg:absolute lg:right-0 lg:top-0 lg:mb-0">
              <button type="button" onClick={goBack} className={cn(heroTopBtn, "lg:hidden")} style={{ background: overlay }} aria-label={t("clube.back")}>
                <ArrowLeft className="h-5 w-5" aria-hidden />
              </button>
              {showHeartBtn ? (
                <button
                  type="button"
                  onClick={() => void openOtherClub({ name: heartName as string, api_id: heartId }, true)}
                  disabled={searchBusy}
                  aria-label={t("clube.my_club_aria")}
                  data-testid="club-heart-btn"
                  className="hc-press inline-flex h-12 min-w-0 items-center justify-center gap-2 rounded-full bg-white px-4 text-[14px] font-bold text-black disabled:opacity-60 lg:px-5 lg:text-[15px]"
                >
                  <Heart className="h-4 w-4 flex-none fill-hc-orange text-hc-orange" aria-hidden />
                  <span className="truncate">{t("clube.go_my_club")}</span>
                </button>
              ) : viewingHeart ? (
                <span className="inline-flex h-12 min-w-0 items-center gap-2 rounded-full px-4 text-[14px] font-bold lg:px-5 lg:text-[15px]" style={{ background: overlay }} data-testid="club-heart-pill">
                  <Heart className="h-4 w-4 flex-none fill-current" aria-hidden />
                  <span className="truncate">{t("clube.heart_club")}</span>
                </span>
              ) : (
                <span />
              )}
              <button
                type="button"
                onClick={() => {
                  setSearchOpen(true);
                  setSearchMsg(null);
                }}
                aria-label={t("clube.search")}
                data-testid="club-search-toggle"
                className={cn(heroTopBtn, "lg:hidden")}
                style={{ background: overlay }}
              >
                <Search className="h-5 w-5" aria-hidden />
              </button>
            </div>
            {searchMsg && <p className="mb-3 text-center text-sm font-semibold" data-testid="club-search-msg">{searchMsg}</p>}

            {!data && !error && (
              <div className="space-y-4" data-testid="club-hero-skeleton">
                <div className="flex items-center gap-4">
                  <div className="h-[88px] w-[88px] animate-pulse rounded-full" style={{ background: overlay }} />
                  <div className="h-12 w-48 animate-pulse rounded-xl" style={{ background: overlay }} />
                </div>
                <div className="h-24 animate-pulse rounded-[22px]" style={{ background: overlay }} />
              </div>
            )}
            {error && <p className="py-6 text-center text-[16px] font-semibold">{t("clube.error")}</p>}

            {data && (
              <>
                <div className="flex items-center gap-4 lg:gap-7">
                  <div className="grid h-[88px] w-[88px] flex-none place-items-center rounded-full shadow-crest lg:h-[136px] lg:w-[136px]" style={{ background: crestPlateBg(palette) }} data-testid="club-crest-plate">
                    <ClubLogo src={data.team.logo || undefined} alt={data.team.name} clubName={data.team.name} className="h-[64px] w-[64px] object-contain lg:h-[96px] lg:w-[96px]" />
                  </div>
                  <div className="min-w-0">
                    <h1 className="truncate font-display text-[46px] font-extrabold leading-[.95] lg:text-[96px]">{clubDisplayName(data.team.name)}</h1>
                    <p className="mt-1 truncate text-[16px] opacity-90 lg:text-[20px]" data-testid="club-league">
                      {subtitle}
                    </p>
                    {club?.estadio_nome && (
                      <p className="line-clamp-2 text-[16px] leading-snug opacity-90 lg:text-[20px]" data-testid="club-stadium">
                        {/^est[aá]dio\s/i.test(club.estadio_nome.trim()) ? club.estadio_nome : t("clube.stadium_of", { name: club.estadio_nome })}
                      </p>
                    )}
                  </div>
                </div>

                {data.liveSummary && (
                  <p className="mt-4 flex items-center gap-2 text-[13px] font-bold uppercase tracking-[.08em]" data-testid="summary-live">
                    <span className="hc-blink inline-block h-2 w-2 rounded-full bg-red-500" /> {t("clube.live_projection")}
                  </p>
                )}
                <div className={cn("grid grid-cols-6 gap-0.5 rounded-[22px] px-1 py-4 lg:gap-1 lg:px-2 lg:py-5", data.liveSummary ? "mt-2" : "mt-5 lg:mt-7")} style={{ background: overlay }} data-testid="club-summary">
                  {(
                    [
                      ["pts_full", sum.points],
                      ["j_full", sum.played],
                      ["v_full", sum.win],
                      ["e_full", sum.draw],
                      ["d_full", sum.lose],
                      ["sg_full", sum.goalsDiff > 0 ? `+${sum.goalsDiff}` : sum.goalsDiff],
                    ] as [string, number | string][]
                  ).map(([k, v]) => (
                    <div key={k} className="flex min-w-0 flex-col items-center">
                      <span className="font-display text-[30px] font-extrabold leading-none tabular-nums lg:text-[40px]">{v}</span>
                      <span className="mt-1.5 max-w-full text-[12px] tracking-[-.01em] opacity-90 lg:text-[16px] lg:tracking-normal">{t(`clube.${k}`)}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-4 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-1.5" aria-label={t("clube.form")} data-testid="club-form">
                    {sum.form.map((f, i) => (
                      <span key={i} className={cn("grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold", RES_STYLE[f])}>
                        {f}
                      </span>
                    ))}
                  </div>
                  <span className="relative z-10 rounded-full bg-black/55 px-3 py-1 text-[17px] text-white backdrop-blur-sm lg:text-[18px]" data-testid="club-pct">
                    {t("clube.aprov")} <b className="font-bold">{sum.pct}%</b>
                  </span>
                </div>
              </>
            )}
          </div>
        </header>

        {/* Abas (segmentado) + filtro da temporada no computador */}
        <div className="mt-6 flex items-center justify-between gap-4 px-5 lg:mt-7 lg:px-0">
          <nav ref={tabInd.ref} className="no-scrollbar relative flex w-full gap-0.5 overflow-x-auto rounded-full border border-white/[.08] bg-hc-surface p-1.5 lg:w-auto lg:min-w-[600px]" aria-label="clube" data-testid="club-tabs">
            <span aria-hidden className={cn("hc-slide-ind rounded-full bg-white", tabInd.ready && "hc-slide-ind-anim")} style={tabInd.style} />
            {tabs.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => selectTab(k)}
                aria-pressed={tab === k}
                data-active={tab === k ? "true" : "false"}
                className={cn("hc-press relative z-10 h-12 flex-auto whitespace-nowrap rounded-full px-1.5 text-[14px] font-semibold lg:px-5 lg:text-[17px]", tab === k ? cn("text-black", !tabInd.measured && "bg-white") : "text-hc-text-2")}
              >
                {label}
              </button>
            ))}
          </nav>
          {tab === "jogos" && data && filterChips("hidden lg:flex")}
          {tab === "tabela" && <CompetitionChips comps={tables.comps ?? []} selected={tableComp?.leagueId ?? null} onSelect={setCompPick} className="hidden lg:flex" />}
        </div>

        <div className="min-h-[100svh] px-5 pb-10 pt-5 lg:px-0 lg:pt-6" data-testid="club-tab-panel">
          {/* Tabela do campeonato (carrega só quando a aba é aberta) */}
          {tab === "tabela" && (
            <main data-testid="tab-tabela">
              <ClubTable teamId={teamId} teamName={data?.team.name ?? ""} teamLogo={data?.team.logo} primary={palette.primary} tables={tables} comp={tableComp} onSelectComp={setCompPick} />
            </main>
          )}

          {/* Chances (carrega só quando a aba é aberta) */}
          {tab === "chances" && (
            <main data-testid="tab-chances">
              <ClubChances teamId={teamId} leagueId={leagueId} season={season} accent={accent} leagueName={lp.name || undefined} division={lp.division} />
            </main>
          )}

          {/* Play-off de acesso: tabela dos 4 clubes com a chance de subir (só em campeonato com disputa de acesso) */}
          {tab === "playoff" && (
            <main data-testid="tab-playoff">
              <ClubPlayoff teamId={teamId} leagueId={leagueId} season={season} accent={accent} />
            </main>
          )}

          {/* Simulador "E se...?" (carrega só quando a aba é aberta) */}
          {tab === "simular" && (
            <main data-testid="tab-simular">
              <ClubSimulator teamId={teamId} leagueId={leagueId} season={season} accent={accent} />
            </main>
          )}

          {/* Elenco (carrega só quando a aba é aberta) */}
          {tab === "elenco" && (
            <main data-testid="tab-elenco">
              <ClubSquad teamId={teamId} accent={accent} />
            </main>
          )}

          {/* Jogos + ficha do clube */}
          <main hidden={tab !== "jogos"} className={cn(tab === "jogos" && "lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-8")} data-testid="tab-jogos">
            <div>
              {!data && !error && (
                <div className="space-y-3">
                  {[0, 1, 2, 3].map((i) => (
                    <div key={i} className="h-[104px] animate-pulse rounded-card bg-hc-surface" />
                  ))}
                </div>
              )}

              {data && showNextCard && <NextClubGame g={nextGame} teamId={teamId} now={now} language={language} />}

              {data && (
                <>
                  <div className="mb-4 mt-7 flex items-center justify-between gap-3 first:mt-0">
                    <h2 className="font-display text-[28px] font-extrabold uppercase lg:text-[30px]">{t("clube.season_title")}</h2>
                    {filterChips("lg:hidden")}
                  </div>
                  <ul className="space-y-3">
                    {listed.map((g, idx) => {
                      const showHead = activeFilter === "all" && played.length > 0 && listed.some((x) => !DONE.has(x.st)) && (idx === 0 || (DONE.has(g.st) && !DONE.has(listed[idx - 1].st)));
                      return (
                        <Fragment key={g.id}>
                          {showHead && (
                            <li className="px-1 pt-2 text-[14px] font-semibold uppercase tracking-[.08em] text-hc-muted" data-testid="games-head">
                              {DONE.has(g.st) ? t("clube.played") : t("clube.upcoming")}
                            </li>
                          )}
                          <GameLine g={toDayGame(g, data.league, now)} now={now} mainTeamId={teamId} onOpenTeam={onOpenTeam} trustStatus showResult testId="game-row" className={!expanded && idx >= 5 ? "max-lg:hidden" : ""} />
                        </Fragment>
                      );
                    })}
                    {!listed.length && <li className="py-8 text-center text-[16px] text-hc-muted">{t("clube.no_games")}</li>}
                  </ul>
                  {!expanded && listed.length > 5 && (
                    <button type="button" onClick={() => setExpanded(true)} className="mt-5 w-full text-center text-[18px] font-semibold text-hc-orange-text lg:hidden" data-testid="see-all-games">
                      {t("clube.see_n_games", { n: listed.length + (showNextCard ? 1 : 0) })}
                    </button>
                  )}
                </>
              )}
            </div>
            <aside className="mt-8 space-y-5 lg:mt-0">
              {/* Computador (mockup): Chances e "Quanto falta" na coluna da direita, acima da ficha */}
              {isDesktop && data && <ClubChances teamId={teamId} leagueId={leagueId} season={season} accent={accent} leagueName={lp.name || undefined} division={lp.division} variant="side" />}
              <ClubFicha row={club} loading={clubLoading && !error} competitions={fichaComps} canFix={viewingHeart} />
            </aside>
          </main>
        </div>
      </div>
      <ClubSearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} tab={tab} />
    </div>
  );
};

/** "PRÓXIMO JOGO · R1" em destaque (borda laranja): escudos, data grande e hora; ao vivo, o placar e o minuto em vermelho. */
function NextClubGame({ g, teamId, now, language }: { g: Game; teamId: number; now: number; language: string }) {
  const { t } = useTranslationApp();
  const live = LIVE.has(g.st);
  const brk = BREAK.has(g.st);
  const d = new Date(g.date);
  const day = new Intl.DateTimeFormat(language, { day: "2-digit", month: "short" }).format(d).replace(".", "").replace(" de ", " ");
  const wd = new Intl.DateTimeFormat(language, { weekday: "short" }).format(d).replace(".", "");
  const hm = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(d);
  const rl = roundLabel(g.r);
  const home = g.h === teamId;
  const minute = () => {
    const base = g.el ?? 0;
    if (g.ex && g.ex > 0) return `${base}+${g.ex}'`;
    const extra = g.upd ? Math.min(3, Math.max(0, Math.floor((now - new Date(g.upd).getTime()) / 60_000))) : 0;
    const cap = g.st === "1H" ? 45 : g.st === "2H" ? 90 : g.st === "ET" ? 120 : 999;
    return `${Math.min(cap, base + extra)}'`;
  };
  const Side = ({ name, logo }: { name: string; logo: string | null }) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2.5">
      <span className="grid h-[64px] w-[64px] place-items-center rounded-full bg-hc-surface-3">
        <ClubLogo src={logo || undefined} alt={name} clubName={name} className="!h-[72%] !w-[72%] object-contain" />
      </span>
      <span className="max-w-full truncate text-[18px] font-semibold">{clubDisplayName(name)}</span>
    </div>
  );
  return (
    <article className="rounded-card-lg border border-hc-orange bg-hc-surface p-5 lg:p-6" data-testid="game-next">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-bold uppercase tracking-[.08em] text-hc-orange-text">
          {t("clube.next_game")}
          {rl && ` · ${rl}`}
        </p>
        <span className={cn("rounded-full px-3 py-1 text-[14px] font-semibold", home ? "bg-hc-orange-bg text-hc-orange-soft" : "bg-hc-surface-3 text-hc-text-2")} data-testid="game-venue">
          {home ? t("clube.home") : t("clube.away")}
        </span>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <Side name={g.hn} logo={g.hl} />
        <div className="flex flex-none flex-col items-center px-1 text-center">
          {live || brk ? (
            <>
              <span className="hc-blink font-display text-[40px] font-extrabold leading-none text-red-500 tabular-nums">
                {g.gh ?? 0} – {g.ga ?? 0}
              </span>
              <span className="hc-blink mt-1.5 text-[15px] font-bold text-red-500" data-testid="game-minute">
                {brk ? t("competitions.halftime") : minute()}
              </span>
            </>
          ) : (
            <>
              <span className="font-display text-[40px] font-extrabold uppercase leading-none">{day}</span>
              <span className="mt-1.5 text-[15px] text-hc-muted">
                {wd.charAt(0).toUpperCase() + wd.slice(1)} · {hm}
              </span>
            </>
          )}
        </div>
        <Side name={g.an} logo={g.al} />
      </div>
    </article>
  );
}

export default Clube;
