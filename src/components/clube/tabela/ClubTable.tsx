/**
 * [CAMINHO]: src/components/clube/tabela/ClubTable.tsx
 * [MÓDULO]: Aba "Tabela" da Página do clube (roteiro visual-novo/tabela). Botões das competições do clube em cima e, embaixo,
 * a classificação (pontos corridos ou o grupo do clube) ou a fase do mata-mata. Vale para qualquer campeonato do mundo.
 */
import { useNavigate } from "react-router-dom";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useLeaguePrognosis } from "@/hooks/useLeaguePrognosis";
import type { ClubTables } from "@/hooks/useClubTables";
import { roundLabel } from "@/lib/competition-phase";
import { competitionName, competitionView, highlightBg, tableZones, type TableCompetition, type TableMatch } from "@/lib/table-view";
import { cn } from "@/lib/utils";
import StandingsGrid from "./StandingsGrid";

/** Botões das competições do clube (a escolhida em branco, com a taça). */
export function CompetitionChips({
  comps,
  selected,
  onSelect,
  className,
}: {
  comps: TableCompetition[];
  selected: number | null;
  onSelect: (leagueId: number) => void;
  className?: string;
}) {
  const { t } = useTranslationApp();
  if (!comps.length) return null;
  return (
    <div className={cn("no-scrollbar flex min-w-0 gap-2.5 overflow-x-auto", className)} role="group" aria-label={t("competitions.title")} data-testid="comp-chips">
      {comps.map((c) => {
        const on = c.leagueId === selected;
        return (
          <button
            key={c.leagueId}
            type="button"
            onClick={() => onSelect(c.leagueId)}
            aria-pressed={on}
            className={cn("hc-press h-12 flex-none whitespace-nowrap rounded-full border px-5 text-[15px] font-semibold", on ? "border-white bg-white text-[#0B0B0C]" : "border-white/[.08] bg-hc-surface text-hc-text-2")}
          >
            {on && <span aria-hidden>🏆 </span>}
            {competitionName(c)} {c.season}
          </button>
        );
      })}
    </div>
  );
}

/** Mata-mata: não existe tabela — mostra a fase e o confronto do clube. */
function KnockoutCard({ match }: { match: TableMatch | null }) {
  const { t, language } = useTranslationApp();
  const d = match ? new Date(match.date) : null;
  const when = d ? `${new Intl.DateTimeFormat(language, { weekday: "short", day: "2-digit", month: "2-digit" }).format(d).replace(".", "")} · ${new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(d)}` : "";
  const side = (x: TableMatch["home"]) => (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2">
      <ClubLogo src={x.logo || undefined} alt={x.name} clubName={x.name} size="lg" />
      <span className="max-w-full truncate text-[16px] font-semibold">{clubDisplayName(x.name)}</span>
    </div>
  );
  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-5 text-center lg:p-7" data-testid="knockout-note">
      <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t("competitions.phase")}</p>
      <p className="mt-1 font-display text-[30px] font-extrabold uppercase leading-tight">{roundLabel(match?.league?.round, language)}</p>
      {match && (
        <>
          <div className="mt-4 flex items-start gap-3">
            {side(match.home)}
            <span className="pt-4 font-display text-[28px] font-extrabold tabular-nums">
              {match.goals?.home != null ? `${match.goals.home} – ${match.goals.away ?? 0}` : "×"}
            </span>
            {side(match.away)}
          </div>
          <p className="mt-3 text-[14px] text-hc-muted">{when}</p>
        </>
      )}
      <p className="mt-3 text-[15px] leading-snug text-hc-text-2">{t("competitions.knockout_note")}</p>
    </section>
  );
}

export default function ClubTable({
  teamId,
  primary,
  tables,
  comp,
  onSelectComp,
}: {
  teamId: number;
  /** Cor principal do clube (destaque da linha). */
  primary: string;
  tables: ClubTables;
  /** Competição escolhida (null enquanto carrega ou sem competição). */
  comp: TableCompetition | null;
  onSelectComp: (leagueId: number) => void;
}) {
  const { t, language } = useTranslationApp();
  const navigate = useNavigate();
  const view = comp ? competitionView(comp, teamId) : null;
  // Faixas e chances do campeonato (cálculo pronto no servidor, compartilhado com a aba Chances)
  const { data: prog } = useLeaguePrognosis<any>(comp?.leagueId, comp?.season, !!view && !view.knockout);

  if (tables.failed) return <p className="py-10 text-center text-[16px] text-hc-muted">{t("clube.error")}</p>;
  if (!tables.comps)
    return (
      <div className="space-y-3" data-testid="table-loading">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-card-lg bg-hc-surface" />
        ))}
      </div>
    );
  if (!comp || !view)
    return (
      <div className="rounded-card-lg border border-white/[.07] bg-hc-surface p-6 text-center text-[16px] text-hc-text-2" data-testid="table-empty">
        {t("competitions.empty")}
      </div>
    );

  // só vale a resposta do campeonato que está na tela (ao trocar de botão, a anterior ainda pode estar em mãos)
  const sameLeague = prog?.league?.id == null || prog.league.id === comp.leagueId;
  const grp = sameLeague && prog?.supported ? (prog.groups as any[] | undefined)?.find((g) => !g.unsupported && g.teams?.some((x: any) => x.id === teamId)) : null;
  const zones = view.notStarted ? [] : tableZones(comp.leagueId, view.rows.length, grp?.zones, language, t("tabela.neutral"));
  const openTeam = (id: number) => navigate(`/clube/${id}?liga=${comp.leagueId}&temp=${comp.season}&aba=tabela`);

  return (
    <div className="space-y-4" data-testid="club-table">
      <CompetitionChips comps={tables.comps} selected={comp.leagueId} onSelect={onSelectComp} className="lg:hidden" />

      {view.live && (
        <p className="flex items-center gap-2 text-[13px] font-bold uppercase tracking-[.08em] text-red-500" data-testid="table-live">
          <span className="hc-blink inline-block h-2 w-2 rounded-full bg-red-500" /> {t("competitions.live")}
        </p>
      )}

      {view.knockout ? (
        <KnockoutCard match={view.focus} />
      ) : (
        <section className="rounded-card-lg border border-white/[.07] bg-hc-surface py-3" data-testid="table-card">
          {view.notStarted && (
            <p className="px-3 pb-2 text-[13px] text-hc-muted" data-testid="not-started-note">
              {t("competitions.not_started_table")}
            </p>
          )}
          {view.group && <p className="px-3 pb-2 text-[13px] font-bold uppercase tracking-[.08em] text-hc-muted" data-testid="my-group">{view.group}</p>}
          <div className="no-scrollbar overflow-x-auto" data-testid="table-scroll">
            <StandingsGrid rows={view.rows} zones={zones} teamId={teamId} highlight={highlightBg(primary)} onOpenTeam={openTeam} />
          </div>
        </section>
      )}
    </div>
  );
}
