/**
 * [CAMINHO]: src/components/jogos/GameLine.tsx
 * [MÓDULO]: Linha de jogo do design novo (mockup aprovado, tela 05): em cima "R2 · Sáb, 09/01 · 16:00" e a pílula Casa/Fora
 * (do ponto de vista do time do torcedor); embaixo mandante + escudo · "×" ou placar · escudo + visitante.
 * Ao vivo: minuto e placar em vermelho piscando; encerrado: "Fim" e o vencedor em destaque. Dado velho nunca aparece
 * como ao vivo (mesma regra de antes: isStale / liveMinuteLabel). Tocar num time abre a Página do clube dele.
 */
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { isStale, liveMinuteLabel, type LeagueFixture } from "@/components/dashboard/LeagueLiveStrip";
import type { DayGame } from "@/hooks/useDayGames";
import { roundNumber } from "@/components/inicio/ProximoJogoCard";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

const LIVE = new Set(["1H", "2H", "ET", "LIVE", "P"]);
const BREAK = new Set(["HT", "BT"]);
const DONE = new Set(["FT", "AET", "PEN"]);

export type GamePhase = "live" | "break" | "done" | "postponed" | "cancelled" | "stale" | "scheduled";

/** Em que pé está o jogo agora (com a mesma proteção contra dado velho de antes). */
export function gamePhase(g: DayGame, now: number, trustStatus = false): GamePhase {
  // trustStatus: a Página do clube sempre seguiu o status do jogo como veio (dados do club-season, atualizados a cada 20 s)
  const stale = !trustStatus && isStale(g as unknown as LeagueFixture, now);
  const over3h = !trustStatus && now - new Date(g.kickoff).getTime() > 3 * 3600 * 1000;
  if (LIVE.has(g.status) && !stale && !over3h) return "live";
  if (BREAK.has(g.status) && !stale && !over3h) return "break";
  if (DONE.has(g.status) || ((LIVE.has(g.status) || BREAK.has(g.status)) && over3h)) return "done";
  if (g.status === "PST" || g.status === "SUSP" || g.status === "INT") return "postponed";
  if (g.status === "CANC" || g.status === "ABD") return "cancelled";
  if (stale) return "stale";
  return "scheduled";
}

/** "Sáb, 09/01 · 16:00" */
export function gameWhen(iso: string, language: string) {
  const d = new Date(iso);
  const wd = new Intl.DateTimeFormat(language, { weekday: "short" }).format(d).replace(".", "");
  const dm = new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit" }).format(d);
  const hm = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(d);
  return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${dm} · ${hm}`;
}

export default function GameLine({
  g,
  now,
  mainTeamId,
  onOpenTeam,
  showDate = true,
  trustStatus = false,
  showResult = false,
  testId = "match-row",
  className = "",
}: {
  g: DayGame;
  now: number;
  /** Time do torcedor: define Casa/Fora e o destaque. */
  mainTeamId?: number | null;
  onOpenTeam: (teamId: number, leagueId: number, season: number | null) => void;
  showDate?: boolean;
  trustStatus?: boolean;
  /** Jogo encerrado: mostra V/E/D do time do torcedor (Página do clube). */
  showResult?: boolean;
  testId?: string;
  className?: string;
}) {
  const { t, language } = useTranslationApp();
  const phase = gamePhase(g, now, trustStatus);
  const hasScore = g.goals_home != null && g.goals_away != null;
  const showScore = hasScore && phase !== "scheduled" && phase !== "postponed" && phase !== "cancelled";
  const hot = phase === "live" || phase === "break";
  const done = phase === "done";
  const homeWon = done && hasScore && (g.goals_home as number) > (g.goals_away as number);
  const awayWon = done && hasScore && (g.goals_away as number) > (g.goals_home as number);
  const rn = roundNumber(g.round);
  const time = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(new Date(g.kickoff));
  const side = mainTeamId ? (g.home_id === mainTeamId ? "home" : g.away_id === mainTeamId ? "away" : null) : null;
  const result =
    showResult && side && done && hasScore
      ? (() => {
          const mine = side === "home" ? (g.goals_home as number) : (g.goals_away as number);
          const other = side === "home" ? (g.goals_away as number) : (g.goals_home as number);
          return mine > other ? "V" : mine === other ? "E" : "D";
        })()
      : null;

  let status: React.ReactNode = null;
  if (phase === "live")
    status = (
      <span className="hc-blink font-bold tabular-nums text-red-500" data-testid="row-minute">
        {liveMinuteLabel(g as unknown as LeagueFixture, now)}
      </span>
    );
  else if (phase === "break") status = <span className="hc-blink font-bold text-red-500" data-testid="row-minute">{t("jogos.ht")}</span>;
  else if (phase === "done") status = <span className="font-semibold text-hc-muted">{t("jogos.ft")}</span>;
  else if (phase === "postponed") status = <span className="font-semibold text-amber-400">{t("jogos.postponed")}</span>;
  else if (phase === "cancelled") status = <span className="font-semibold text-hc-faint">{t("jogos.cancelled")}</span>;

  const Team = ({ id, name, logo, strong, right }: { id: number | null; name: string | null; logo: string | null; strong: boolean; right?: boolean }) => (
    <button
      type="button"
      onClick={() => id && onOpenTeam(id, g.league_id, g.season)}
      className={cn("flex min-w-0 flex-1 items-center gap-1.5 lg:gap-2.5", right ? "justify-start text-left" : "flex-row-reverse justify-start text-right")}
      aria-label={name || ""}
    >
      <span className="grid h-8 w-8 flex-none place-items-center rounded-full bg-hc-surface-3 lg:h-11 lg:w-11">
        <ClubLogo src={logo || undefined} alt={name || ""} clubName={name || undefined} className="!h-[72%] !w-[72%] object-contain" />
      </span>
      <span className={cn("line-clamp-2 min-w-0 hyphens-auto break-words text-[14px] leading-tight lg:text-[18px]", strong || (id != null && id === mainTeamId) ? "font-semibold text-hc-text" : done ? "text-hc-text-2" : "text-hc-text")}>
        {clubDisplayName(name || "")}
      </span>
    </button>
  );

  return (
    <li
      className={cn("rounded-card border border-white/[.07] bg-hc-surface px-3.5 py-3.5 lg:px-5 lg:py-4", className)}
      data-testid={testId}
    >
      <div className="flex items-center justify-between gap-2 text-[14px] text-hc-muted lg:text-[15px]">
        <p className="min-w-0 truncate">
          {rn && <b className="font-semibold text-hc-text-2">R{rn}</b>}
          {rn && " · "}
          {showDate ? gameWhen(g.kickoff, language) : time}
          {status && <> · {status}</>}
        </p>
        <span className="flex flex-none items-center gap-2">
        {result && (
          <span
            className={cn("grid h-7 w-7 place-items-center rounded-full text-[13px] font-bold", result === "V" ? "bg-[var(--hc-success)] text-black" : result === "E" ? "bg-amber-500 text-black" : "bg-red-600 text-white")}
            data-testid="game-result"
          >
            {result}
          </span>
        )}
        {side && (
          <span
            className={cn("flex-none rounded-full px-3 py-1 text-[13px] font-semibold", side === "home" ? "bg-[var(--hc-success-bg)] text-[var(--hc-success-text)]" : "bg-hc-surface-3 text-hc-text-2")}
            data-testid="row-side"
          >
            {side === "home" ? t("jogos.home") : t("jogos.away")}
          </span>
        )}
        </span>
      </div>
      <div className="mt-2.5 flex items-center gap-2 lg:gap-3">
        <Team id={g.home_id} name={g.home_name} logo={g.home_logo} strong={homeWon} />
        <span className={cn("flex-none text-center tabular-nums", showScore ? "min-w-[56px] font-display text-[24px] font-extrabold" : "w-4 text-[13px] lg:w-6 text-[var(--hc-off)]", hot && "hc-blink text-red-500")} data-testid="row-score">
          {showScore ? `${g.goals_home} – ${g.goals_away}` : "×"}
        </span>
        <Team id={g.away_id} name={g.away_name} logo={g.away_logo} strong={awayWon} right />
      </div>
    </li>
  );
}
