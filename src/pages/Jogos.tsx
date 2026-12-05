/**
 * [CAMINHO]: src/pages/Jogos.tsx
 * [MÓDULO]: Tela "JOGOS" (mockup aprovado, tela 05). Ordem: título + "Nenhum ao vivo"/"N ao vivo" (+ lupa no celular) →
 * chips (time do coração · Simpatias com os escudos · Todos) → mês + semana em cartões (hoje em laranja; ponto laranja
 * nos dias com jogo do time do coração, branco nos de simpatia) + legenda → jogos do dia ou estado vazio que leva ao
 * próximo jogo → "PRÓXIMOS JOGOS" (cartão grande + linhas) → "Ver os N jogos". Computador: semana em 8 colunas,
 * dia à esquerda e próximos jogos à direita.
 * Mantido do visual anterior: só os campeonatos do clube (e das simpatias), "Ao vivo" filtra os jogos ao vivo, puxar para
 * atualizar, deslizar para trocar de dia, atualização sozinha, aviso de clube consultado com "Meu clube", e o atalho
 * "Tabela e chances" de cada campeonato (a tabela completa fica na Página do clube). Tudo lido do nosso banco.
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { CalendarDays, ChevronLeft, ChevronRight, Loader2, Search, WifiOff } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { useClubCompetitions, useClubsCompetitions, useCompetitionGames, useTeamsSchedule, LIVE_STATUSES, type DayGame } from "@/hooks/useDayGames";
import { usePullToRefresh } from "@/hooks/usePullToRefresh";
import { useMySympathies } from "@/hooks/useMySympathies";
import { ClubLogo } from "@/components/ClubLogo";
import { ClubSearchSheet, roundBtn } from "@/components/hc/ClubSearchSheet";
import GameLine from "@/components/jogos/GameLine";
import NextGameCard from "@/components/jogos/NextGameCard";
import { leagueTitle } from "@/components/inicio/TabelaCard";
import { clubDisplayName, countryDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

type Chip = "heart" | "symp" | "all";
const DONE = new Set(["FT", "AET", "PEN", "CANC", "ABD", "AWD", "WO"]);

export const dayStart = (ts: number) => {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};
export const addDays = (ts: number, n: number) => {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
};
/** Domingo da semana do dia (a faixa mostra domingo a domingo: 8 dias, como no mockup). */
export const weekStartOf = (ts: number) => {
  const d = new Date(dayStart(ts));
  d.setDate(d.getDate() - d.getDay());
  return d.getTime();
};

const sortGames = (a: DayGame, b: DayGame) => {
  const la = LIVE_STATUSES.has(a.status) ? 0 : 1;
  const lb = LIVE_STATUSES.has(b.status) ? 0 : 1;
  return la - lb || new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime();
};

export default function Jogos() {
  const { t, language } = useTranslationApp();
  const navigate = useNavigate();
  const { viewedClubName, viewedClubId, heartClubName, resetToHeart, isViewingHeart } = useViewedClub();
  const sympathies = useMySympathies();

  const [sel, setSel] = useState(() => dayStart(Date.now()));
  const [weekStart, setWeekStart] = useState(() => weekStartOf(Date.now()));
  const [chip, setChip] = useState<Chip>("heart");
  const [onlyLive, setOnlyLive] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const dateInput = useRef<HTMLInputElement>(null);
  const strip = useRef<HTMLDivElement>(null);

  // Trocar de dia NÃO joga a página para o topo (isso dava o "pulo"). Se a faixa dos dias saiu da tela (o torcedor
  // deslizou lá embaixo na lista), a página sobe suave só até ela. Abrir a tela já começa no topo (ScrollToTop).
  const firstSel = useRef(true);
  useEffect(() => {
    if (firstSel.current) {
      firstSel.current = false;
      return;
    }
    const box = strip.current;
    if (!box) return;
    const top = box.getBoundingClientRect().top;
    if (top < 0) window.scrollTo({ top: Math.max(0, window.scrollY + top - 96), behavior: "smooth" });
  }, [sel]);

  // Celular: o dia escolhido fica visível na faixa (só rola a faixa, nunca a página). Dentro da mesma semana desliza;
  // semana nova (ou 1ª pintura) vai direto ao lugar, sem "voar" desde a posição da semana anterior.
  const lastWeek = useRef<number | null>(null);
  useEffect(() => {
    const box = strip.current;
    const el = box?.querySelector<HTMLElement>('[aria-selected="true"]');
    const sameWeek = lastWeek.current === weekStart;
    lastWeek.current = weekStart;
    if (!box || !el || typeof box.scrollTo !== "function" || box.scrollWidth <= box.clientWidth) return;
    box.scrollTo({ left: el.offsetLeft - box.offsetLeft - (box.clientWidth - el.clientWidth) / 2, behavior: sameWeek ? "smooth" : "auto" });
  }, [sel, weekStart, viewedClubName]);

  // direção da última troca de dia (a lista entra deslizando do lado certo)
  const [dir, setDir] = useState<1 | -1>(1);
  const pickDay = useCallback((ts: number) => {
    const d = dayStart(ts);
    setOnlyLive(false);
    setSel((cur) => {
      if (d !== cur) setDir(d > cur ? 1 : -1);
      return d;
    });
    // A faixa mostra 8 dias (domingo a domingo). Dia que já está na faixa NÃO troca a semana: antes, tocar no
    // último domingo trocava a faixa inteira debaixo do dedo. Só muda de semana se o dia estiver fora da faixa.
    setWeekStart((w) => (d >= w && d <= addDays(w, 7) ? w : weekStartOf(d)));
  }, []);

  // Clube principal (coração, ou o consultado) e as simpatias, cada um com os campeonatos dele
  const { team, competitions, loading: loadingComps, failed: compsFailed } = useClubCompetitions(viewedClubName, viewedClubId);
  const sympNames = useMemo(() => (isViewingHeart ? sympathies.filter((n) => n !== viewedClubName) : []), [isViewingHeart, sympathies, viewedClubName]);
  const sympComps = useClubsCompetitions(sympNames);
  const sympTeams = useMemo(() => sympNames.map((n) => sympComps[n]?.team).filter((x): x is NonNullable<typeof x> => !!x), [sympNames, sympComps]);
  const sympIds = useMemo(() => new Set(sympTeams.map((s) => s.id)), [sympTeams]);
  const allComps = useMemo(() => {
    const m = new Map(competitions.map((c) => [c.leagueId, c]));
    for (const n of sympNames) for (const c of sympComps[n]?.competitions ?? []) if (!m.has(c.leagueId)) m.set(c.leagueId, c);
    return [...m.values()];
  }, [competitions, sympNames, sympComps]);
  const leagueIds = useMemo(() => allComps.map((c) => c.leagueId), [allComps]);

  const range = useMemo(() => ({ from: weekStart, to: addDays(weekStart, 8) }), [weekStart]);
  const { games: weekGames, loading: loadingGames, failed, pending, reload, reloadLoud } = useCompetitionGames(leagueIds, range);
  const loading = loadingComps || loadingGames;
  // Semana nova carregando: a área do dia guarda a altura que tinha (a seção "Próximos jogos" não sobe e desce).
  const dayBox = useRef<HTMLDivElement>(null);
  const lastDayH = useRef<number | undefined>(undefined);
  const holdHeight = pending && !failed; // já no 1º quadro depois do toque (antes de a busca começar)
  useLayoutEffect(() => {
    if (!holdHeight && dayBox.current) lastDayH.current = dayBox.current.offsetHeight;
  });

  const teamIds = useMemo(() => [team?.id, ...sympTeams.map((s) => s.id)].filter((x): x is number => !!x), [team, sympTeams]);
  const seasons = useMemo(() => competitions.map((c) => c.season), [competitions]);
  const schedule = useTeamsSchedule(teamIds, leagueIds, team?.id ?? null, seasons);
  // Semana = calendário dos campeonatos + agenda do próprio time (que às vezes tem jogos que o calendário ainda não tem)
  const games = useMemo(() => {
    const seen = new Set(weekGames.map((g) => g.fixture_id));
    const extra = schedule.upcoming.filter((g) => {
      const k = new Date(g.kickoff).getTime();
      return k >= range.from && k < range.to && !seen.has(g.fixture_id);
    });
    return extra.length ? [...weekGames, ...extra] : weekGames;
  }, [weekGames, schedule.upcoming, range]);

  const isHeartGame = useCallback((g: DayGame) => !!team && (g.home_id === team.id || g.away_id === team.id), [team]);
  const isSympGame = useCallback((g: DayGame) => (g.home_id != null && sympIds.has(g.home_id)) || (g.away_id != null && sympIds.has(g.away_id)), [sympIds]);
  const inChip = useCallback((g: DayGame) => (chip === "heart" ? isHeartGame(g) : chip === "symp" ? isSympGame(g) : true), [chip, isHeartGame, isSympGame]);

  const days = useMemo(() => Array.from({ length: 8 }, (_, i) => addDays(weekStart, i)), [weekStart]);
  const marks = useMemo(() => {
    const m = new Map<number, { heart: boolean; symp: boolean }>();
    for (const g of games) {
      const k = dayStart(new Date(g.kickoff).getTime());
      const cur = m.get(k) ?? { heart: false, symp: false };
      if (isHeartGame(g)) cur.heart = true;
      else if (isSympGame(g)) cur.symp = true;
      m.set(k, cur);
    }
    return m;
  }, [games, isHeartGame, isSympGame]);

  const liveGames = useMemo(() => games.filter((g) => LIVE_STATUSES.has(g.status)), [games]);
  const liveCount = liveGames.length;

  // Relógio dos minutos e atualização sozinha (só com a aba visível)
  useEffect(() => {
    const clock = setInterval(() => setNow(Date.now()), 15_000);
    const poll = setInterval(() => {
      if (!document.hidden) void reload();
    }, liveCount > 0 ? 45_000 : 5 * 60_000);
    return () => {
      clearInterval(clock);
      clearInterval(poll);
    };
  }, [liveCount, reload]);

  const { pull, refreshing, ready } = usePullToRefresh(reloadLoud);

  // Deslizar para os lados troca o dia
  const touch = useRef<{ x: number; y: number } | null>(null);
  // toque que começa numa faixa que rola para os lados (dias, filtros) é rolagem dela, não troca de dia
  const onTouchStart = (e: React.TouchEvent) => {
    const inScroller = (e.target as HTMLElement).closest?.('[data-testid="day-strip"], [data-testid="jogos-chips"], .no-scrollbar');
    touch.current = inScroller ? null : { x: e.touches[0].clientX, y: e.touches[0].clientY };
  };
  const onTouchEnd = (e: React.TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s || onlyLive) return;
    const dx = e.changedTouches[0].clientX - s.x;
    const dy = e.changedTouches[0].clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 1.8) pickDay(addDays(sel, dx < 0 ? 1 : -1));
  };

  const openTeam = useCallback(
    (teamId: number, leagueId: number, season: number | null) => navigate(`/clube/${teamId}?liga=${leagueId}&temp=${season ?? new Date().getFullYear()}`),
    [navigate],
  );

  const dayGames = useMemo(
    () => (onlyLive ? liveGames : games.filter((g) => dayStart(new Date(g.kickoff).getTime()) === sel && inChip(g))),
    [onlyLive, liveGames, games, sel, inChip],
  );
  const sections = useMemo(() => {
    const comps = [...allComps];
    for (const g of dayGames)
      if (!comps.some((c) => c.leagueId === g.league_id))
        comps.push({ leagueId: g.league_id, leagueName: g.league_name || "", leagueLogo: g.league_logo, country: g.country, season: g.season ?? new Date(g.kickoff).getFullYear() });
    return comps.map((c) => ({ c, rows: dayGames.filter((g) => g.league_id === c.leagueId).sort(sortGames) })).filter((s) => s.rows.length > 0);
  }, [allComps, dayGames]);

  // Próximo jogo depois do dia escolhido (no filtro atual): primeiro na semana carregada, senão na agenda
  const nextAfter = useMemo(() => {
    const after = addDays(sel, 1);
    const seen = new Set<number>();
    return [...games, ...schedule.upcoming]
      .filter((g) => !seen.has(g.fixture_id) && (seen.add(g.fixture_id), true))
      .filter((g) => new Date(g.kickoff).getTime() >= after && !DONE.has(g.status) && inChip(g))
      .sort((a, b) => new Date(a.kickoff).getTime() - new Date(b.kickoff).getTime())[0];
  }, [games, schedule.upcoming, sel, inChip]);

  const upcoming = useMemo(() => schedule.upcoming.filter((g) => (chip === "all" ? true : inChip(g))).slice(0, 4), [schedule.upcoming, chip, inChip]);

  const clubLabel = clubDisplayName(team?.name || viewedClubName || "");
  const today = dayStart(now);
  const fmt = (o: Intl.DateTimeFormatOptions, ts: number) => new Intl.DateTimeFormat(language, o).format(new Date(ts)).replace(".", "");
  const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  const monthRef = days.some((d) => d === sel) ? sel : addDays(weekStart, 3);
  const monthYear = fmt({ month: "long", year: "numeric" }, monthRef).replace(" de ", " ");
  const month = fmt({ month: "long" }, monthRef);

  const nextSentence = (g: DayGame) => {
    const ts = new Date(g.kickoff).getTime();
    const vals = { weekday: fmt({ weekday: "long" }, ts).replace(/-feira$/, ""), date: fmt({ day: "2-digit", month: "2-digit" }, ts), time: fmt({ hour: "2-digit", minute: "2-digit" }, ts), club: clubLabel };
    return chip === "heart" ? t("jogos.next_of_club", vals) : chip === "symp" ? t("jogos.next_of_symp", vals) : t("jogos.next_any", vals);
  };
  const mainLeague = upcoming[0]?.league_id ?? competitions[0]?.leagueId;
  const mainSeason = upcoming[0]?.season ?? competitions[0]?.season ?? new Date().getFullYear();

  const chipCls = (on: boolean) =>
    cn("hc-press flex h-[52px] flex-none items-center gap-3 rounded-full border px-4 text-[16px] font-semibold lg:h-[64px] lg:px-5 lg:text-[18px]", on ? "border-white bg-white text-[#0B0B0C]" : "border-white/[.08] bg-hc-surface text-hc-text");

  const liveLabel = liveCount === 0 ? t("jogos.none_live") : liveCount === 1 ? t("jogos.live_one") : t("jogos.live_n", { n: liveCount });

  return (
    <div className="min-h-screen overflow-x-hidden bg-hc-bg text-hc-text" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>

      {/* Indicador de "puxar para atualizar" */}
      <div className="flex h-0 items-end justify-center overflow-visible" aria-hidden>
        {(pull > 8 || refreshing) && (
          <div className="mb-[-28px] flex h-7 items-center gap-2 rounded-full bg-hc-surface-2 px-3 text-[12px] font-semibold text-hc-muted" style={{ transform: `translateY(${Math.min(pull, 60)}px)`, transition: pull ? "none" : "transform var(--dur-base) var(--ease-out)" }}>
            <Loader2 className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} /> {ready ? t("jogos.release") : t("jogos.pull")}
          </div>
        )}
      </div>

      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14" data-testid="jogos-main">
        {/* Título + ao vivo (+ lupa no celular) */}
        <div className="flex items-center justify-between gap-3">
          <h1 className="font-display text-[44px] font-extrabold leading-none lg:text-[72px]">{t("jogos.title")}</h1>
          <div className="flex items-center gap-2 lg:self-end">
            <button
              type="button"
              onClick={() => setOnlyLive((v) => !v)}
              aria-pressed={onlyLive}
              disabled={liveCount === 0 && !onlyLive}
              data-testid="live-toggle"
              className={cn(
                "flex h-11 items-center gap-2 rounded-full border px-4 text-[15px] font-semibold lg:text-base",
                liveCount > 0 ? (onlyLive ? "border-red-500 bg-red-600 text-white" : "border-red-500/40 bg-red-600/15 text-red-400") : "border-white/[.08] text-hc-muted",
              )}
            >
              <span className={cn("h-2 w-2 rounded-full", liveCount > 0 ? "hc-blink bg-red-500" : "bg-[var(--hc-off)]")} aria-hidden />
              <span data-testid="live-label">{liveLabel}</span>
              <span className="sr-only" data-testid="live-count">{liveCount}</span>
            </button>
            <button type="button" className={cn(roundBtn, "lg:hidden")} aria-label={t("inicio.search_club")} onClick={() => setSearchOpen(true)} data-testid="search-toggle">
              <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />
            </button>
          </div>
        </div>

        {/* Clube consultado (não é o do coração) */}
        {!isViewingHeart && heartClubName && viewedClubName && (
          <div className="mt-3 flex items-center gap-3 text-[15px] text-hc-muted" data-testid="club-chip">
            <span>
              {t("jogos.consulting_club", { club: clubLabel })}
            </span>
            <button type="button" onClick={resetToHeart} data-testid="back-to-mine" className="font-semibold text-hc-orange-text">
              {t("jogos.back_to_mine")}
            </button>
          </div>
        )}

        {!viewedClubName ? (
          <p className="py-16 text-center text-[16px] text-hc-muted" data-testid="jogos-pick">
            {t("jogos.pick_club")}
          </p>
        ) : (
          <>
            {/* Chips + mês (computador) */}
            <div className="mt-5 flex items-center justify-between gap-4 lg:mt-8">
              <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 lg:mx-0 lg:px-0" role="tablist" aria-label={t("jogos.filter")} data-testid="jogos-chips">
                <button type="button" role="tab" aria-selected={chip === "heart"} onClick={() => setChip("heart")} className={chipCls(chip === "heart")} data-testid="chip-heart">
                  <ClubLogo src={team?.logo || undefined} alt={clubLabel} clubName={team?.name || viewedClubName} size="xs" />
                  {clubLabel}
                </button>
                {sympTeams.length > 0 && (
                  <button type="button" role="tab" aria-selected={chip === "symp"} onClick={() => setChip("symp")} className={chipCls(chip === "symp")} data-testid="chip-symp">
                    <span className="flex -space-x-2">
                      {sympTeams.slice(0, 4).map((s) => (
                        <span key={s.id} className="grid h-8 w-8 place-items-center rounded-full bg-hc-surface-3 ring-2 ring-hc-surface">
                          <ClubLogo src={s.logo || undefined} alt={s.name} clubName={s.name} className="!h-[72%] !w-[72%] object-contain" />
                        </span>
                      ))}
                    </span>
                    {t("jogos.sympathies")}
                  </button>
                )}
                <button type="button" role="tab" aria-selected={chip === "all"} onClick={() => setChip("all")} className={chipCls(chip === "all")} data-testid="chip-all">
                  {t("jogos.all")}
                </button>
              </div>
              <div className="hidden flex-none items-center gap-5 lg:flex">
                <button type="button" className={cn(roundBtn, "h-[64px] w-[64px]")} aria-label={t("jogos.prev_week")} onClick={() => setWeekStart((w) => addDays(w, -7))} data-testid="week-prev">
                  <ChevronLeft className="h-6 w-6" aria-hidden />
                </button>
                <p className="min-w-[200px] text-center font-display text-[34px] font-extrabold uppercase" data-testid="month-label">{monthYear}</p>
                <button type="button" className={cn(roundBtn, "h-[64px] w-[64px]")} aria-label={t("jogos.next_week")} onClick={() => setWeekStart((w) => addDays(w, 7))} data-testid="week-next">
                  <ChevronRight className="h-6 w-6" aria-hidden />
                </button>
              </div>
            </div>

            {/* Mês + Calendário (celular) */}
            <div className="mt-7 flex items-center justify-between lg:hidden">
              <p className="font-display text-[28px] font-extrabold uppercase">{month}</p>
              <button
                type="button"
                className="relative flex items-center gap-2 text-[17px] font-semibold text-hc-orange-text"
                onClick={() => {
                  const el = dateInput.current as (HTMLInputElement & { showPicker?: () => void }) | null;
                  if (el?.showPicker) el.showPicker();
                  else el?.click();
                }}
                data-testid="calendar-open"
              >
                <CalendarDays className="h-5 w-5" strokeWidth={1.8} aria-hidden />
                {t("jogos.calendar")}
              </button>
              <input
                ref={dateInput}
                type="date"
                className="sr-only"
                tabIndex={-1}
                aria-label={t("jogos.calendar")}
                value={fmtIso(sel)}
                onChange={(e) => e.target.value && pickDay(new Date(`${e.target.value}T12:00:00`).getTime())}
                data-testid="calendar-input"
              />
            </div>

            {/* Semana */}
            <div ref={strip} className="no-scrollbar -mx-5 mt-3 flex gap-2.5 overflow-x-auto px-5 md:mx-0 md:grid md:grid-cols-8 md:overflow-visible md:px-0 lg:mt-8 lg:gap-4" role="tablist" aria-label={t("jogos.days")} data-testid="day-strip">
              {days.map((d) => {
                const on = d === sel && !onlyLive;
                const isToday = d === today;
                const m = marks.get(d);
                const weekday = cap(fmt({ weekday: "short" }, d));
                return (
                  <button
                    key={d}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    aria-label={fmt({ weekday: "long", day: "numeric", month: "long" }, d)}
                    onClick={() => pickDay(d)}
                    className={cn(
                      "hc-press flex h-[96px] w-[78px] flex-none flex-col items-center justify-center gap-1 rounded-[22px] border md:w-auto lg:h-[116px]",
                      on ? "border-hc-orange bg-hc-orange text-hc-on-orange" : isToday ? "border-hc-orange/60 bg-hc-surface" : m?.heart || m?.symp ? "border-white/25 bg-hc-surface" : "border-white/[.07] bg-hc-surface",
                    )}
                    data-testid={`day-${fmtIso(d)}`}
                  >
                    <span className={cn("text-[16px] font-semibold lg:text-[17px]", on ? "" : "text-hc-text-2")}>{isToday ? t("jogos.today") : weekday}</span>
                    <span className="font-display text-[30px] font-extrabold leading-none lg:text-[32px]">{fmt({ day: "2-digit" }, d)}</span>
                    <span className="flex h-2 items-center gap-1">
                      {m?.heart && <span className={cn("h-2 w-2 rounded-full", on ? "bg-hc-on-orange" : "bg-hc-orange")} data-testid="mark-heart" />}
                      {m?.symp && <span className={cn("h-2 w-2 rounded-full", on ? "bg-hc-on-orange/70" : "bg-white")} data-testid="mark-symp" />}
                    </span>
                  </button>
                );
              })}
            </div>
            <div className="mt-3 flex gap-6 text-[15px] text-hc-muted lg:text-base">
              <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-hc-orange" /> {t("jogos.legend_heart")}</span>
              {sympTeams.length > 0 && <span className="flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-white" /> {t("jogos.legend_symp")}</span>}
            </div>

            <div className="mt-7 grid grid-cols-1 gap-10 pb-10 lg:mt-10 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)] lg:items-start lg:gap-8">
              {/* Dia escolhido */}
              <div ref={dayBox} className="space-y-4" style={{ minHeight: holdHeight ? lastDayH.current : undefined }} data-testid="jogos-day">
                {(failed || compsFailed) && (
                  <div className="flex items-center gap-3 rounded-card border border-white/[.07] bg-hc-surface p-4 text-[15px] text-hc-text-2" data-testid="jogos-error">
                    <WifiOff className="h-5 w-5 flex-none" />
                    <span className="flex-1">{t("jogos.error")}</span>
                    <button type="button" onClick={reloadLoud} className="hc-press h-11 rounded-full bg-hc-orange px-5 text-[15px] font-bold text-hc-on-orange">
                      {t("jogos.retry")}
                    </button>
                  </div>
                )}

                {/* semana nova ainda chegando: esqueletos (a lista não some nem fica vazia) */}
                {(pending || (loading && !games.length)) && !failed && !compsFailed && (
                  <div className="space-y-3" data-testid="jogos-loading">
                    {[0, 1, 2].map((i) => (
                      <div key={i} className="h-[104px] animate-pulse rounded-card bg-hc-surface" />
                    ))}
                  </div>
                )}

                {!loading && !failed && !compsFailed && competitions.length === 0 && (
                  <EmptyCard title={t("jogos.no_comp_title")} text={t("jogos.no_competitions", { club: clubLabel })} testid="jogos-no-comp" />
                )}

                {/* troca de dia/filtro: a lista entra numa única animação curta, do lado do gesto */}
                {!pending && (
                  <div key={`${sel}|${chip}|${onlyLive}`} className="hc-day-swap space-y-4" style={{ "--swap-x": `${dir * 16}px` } as React.CSSProperties} data-testid="jogos-day-list">
                  {sections.map(({ c, rows }) => (
                    <section key={c.leagueId} data-testid="sec-league">
                      <div className="mb-3 flex items-center justify-between gap-3">
                        <h2 className="min-w-0 truncate font-display text-[24px] font-bold uppercase lg:text-[28px]">
                          {leagueTitle(c.leagueName)}
                          {c.country && <span data-testid="sec-country" className="ml-2 text-[15px] font-normal normal-case text-hc-muted [font-family:var(--font-body)]">{countryDisplayName(c.country)}</span>}
                        </h2>
                        {team && competitions.some((x) => x.leagueId === c.leagueId) && (
                          <button
                            type="button"
                            onClick={() => navigate(`/clube/${team.id}?liga=${c.leagueId}&temp=${c.season}&aba=chances`)}
                            data-testid="table-link"
                            className="flex flex-none items-center gap-1 text-[15px] font-semibold text-hc-orange-text"
                          >
                            {t("jogos.table_chances")} <ChevronRight className="h-4 w-4" aria-hidden />
                          </button>
                        )}
                      </div>
                      <ul className="space-y-3">
                        {rows.map((g) => (
                          <GameLine key={g.fixture_id} g={g} now={now} mainTeamId={team?.id} onOpenTeam={openTeam} showDate={onlyLive} />
                        ))}
                      </ul>
                    </section>
                  ))}

                  {!loading && !pending && competitions.length > 0 && sections.length === 0 && (
                    <div className="flex flex-col items-center rounded-card-lg border border-white/[.07] bg-hc-surface px-6 py-10 text-center lg:py-12" data-testid="jogos-empty" data-hc-no-reveal>
                      <span className="grid h-16 w-16 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
                        <CalendarDays className="h-7 w-7" strokeWidth={1.8} aria-hidden />
                      </span>
                      <h2 className="mt-5 font-display text-[30px] font-extrabold uppercase lg:text-[34px]">
                        {onlyLive ? t("jogos.empty_live") : sel === today ? t("jogos.no_games_today") : t("jogos.no_games_this_day")}
                      </h2>
                      {!onlyLive && (
                        <p className="mt-2 max-w-[440px] text-[17px] text-hc-text-2">{nextAfter ? nextSentence(nextAfter) : t("jogos.no_next")}</p>
                      )}
                      {!onlyLive && nextAfter && (
                        <button
                          type="button"
                          onClick={() => pickDay(new Date(nextAfter.kickoff).getTime())}
                          data-testid="go-next-day"
                          className="hc-press mt-6 flex h-[58px] items-center gap-2 rounded-full bg-hc-orange px-7 text-[18px] font-bold text-hc-on-orange"
                        >
                          {t("jogos.go_to", { date: fmt({ day: "2-digit", month: "2-digit" }, new Date(nextAfter.kickoff).getTime()) })}
                          <ChevronRight className="h-5 w-5" aria-hidden />
                        </button>
                      )}
                    </div>
                  )}
                  </div>
                )}
              </div>

              {/* Próximos jogos */}
              {upcoming.length > 0 && (
                <section data-testid="proximos-jogos">
                  <h2 className="mb-4 font-display text-[28px] font-extrabold uppercase lg:text-[34px]">{t("jogos.upcoming")}</h2>
                  <NextGameCard g={upcoming[0]} mainTeamId={team?.id} onOpenTeam={openTeam} />
                  {upcoming.length > 1 && (
                    <ul className="mt-3 space-y-3">
                      {upcoming.slice(1).map((g) => (
                        <GameLine key={g.fixture_id} g={g} now={now} mainTeamId={team?.id} onOpenTeam={openTeam} />
                      ))}
                    </ul>
                  )}
                  {chip === "heart" && team && mainLeague && (
                    <button
                      type="button"
                      onClick={() => navigate(`/clube/${team.id}?liga=${mainLeague}&temp=${mainSeason}&aba=jogos`)}
                      className="mt-5 w-full text-center text-[18px] font-semibold text-hc-orange-text"
                      data-testid="all-games-link"
                    >
                      {schedule.total ? t("jogos.see_n_games", { n: schedule.total, club: clubLabel }) : t("jogos.see_all_games", { club: clubLabel })}
                    </button>
                  )}
                </section>
              )}
            </div>
          </>
        )}
      </main>
      <ClubSearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

function fmtIso(ts: number) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function EmptyCard({ title, text, testid }: { title: string; text: string; testid: string }) {
  return (
    <div className="flex flex-col items-center rounded-card-lg border border-white/[.07] bg-hc-surface px-6 py-10 text-center" data-testid={testid}>
      <span className="grid h-16 w-16 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
        <CalendarDays className="h-7 w-7" strokeWidth={1.8} aria-hidden />
      </span>
      <h2 className="mt-5 font-display text-[28px] font-extrabold uppercase">{title}</h2>
      <p className="mt-2 max-w-[440px] text-[16px] text-hc-text-2">{text}</p>
    </div>
  );
}
