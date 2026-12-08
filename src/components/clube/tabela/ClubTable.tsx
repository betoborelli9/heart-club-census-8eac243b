/**
 * [CAMINHO]: src/components/clube/tabela/ClubTable.tsx
 * [MÓDULO]: Aba "Tabela" da Página do clube (roteiro visual-novo/tabela). Botões das competições do clube em cima e, embaixo,
 * "Classificação" com as chances do clube em três cartões e a tabela (pontos corridos ou o grupo do clube) ou a fase do
 * mata-mata. Os números das chances são os mesmos da aba Chances (league-prognosis). Vale para qualquer campeonato do mundo.
 * No celular: cartões, tabela e regras, nessa ordem. Em tela larga: tabela à esquerda; cartões e regras à direita.
 */
import { useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useLeaguePrognosis } from "@/hooks/useLeaguePrognosis";
import type { ClubTables } from "@/hooks/useClubTables";
import { roundLabel } from "@/lib/competition-phase";
import { chanceCards, chanceColumns, chanceValue, competitionName, competitionView, highlightBg, tableZones, type ChanceColumn, type TableCompetition, type TableMatch } from "@/lib/table-view";
import { pctText } from "@/components/clube/ClubChances";
import { playoffPromotion, type PlayoffSeries } from "@/components/clube/PlayoffSection";
import PlayoffTable from "@/components/clube/PlayoffTable";
import { cn } from "@/lib/utils";
import StandingsGrid, { type GridChances } from "./StandingsGrid";
import ChanceCards from "./ChanceCards";
import RulesCard from "./RulesCard";
import ShareButton from "./ShareButton";
import ShareCard from "./ShareCard";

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
  const box = useRef<HTMLDivElement>(null);
  // o campeonato escolhido sempre à vista (no celular os botões rolam para o lado); não mexe na rolagem da página
  useEffect(() => {
    const on = box.current?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (box.current && on) box.current.scrollLeft = on.offsetLeft - (box.current.clientWidth - on.offsetWidth) / 2;
  }, [selected, comps.length]);
  if (!comps.length) return null;
  return (
    <div ref={box} className={cn("no-scrollbar relative flex min-w-0 gap-2.5 overflow-x-auto", className)} role="group" aria-label={t("competitions.title")} data-testid="comp-chips">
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

/** Sem tabela para mostrar (mata-mata, ou classificação ainda não publicada): a fase ou rodada e o confronto do clube. */
function MatchOnlyCard({ match, pending }: { match: TableMatch | null; pending: boolean }) {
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
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-5 text-center lg:p-7" data-testid={pending ? "pending-note" : "knockout-note"}>
      <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t(pending ? "tabela.next_match" : "competitions.phase")}</p>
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
      <p className="mt-3 text-[15px] leading-snug text-hc-text-2">{t(pending ? "competitions.table_pending" : "competitions.knockout_note")}</p>
    </section>
  );
}

export default function ClubTable({
  teamId,
  teamName,
  teamLogo,
  primary,
  tables,
  comp,
  onSelectComp,
}: {
  teamId: number;
  teamName: string;
  teamLogo?: string | null;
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
  const hasTable = !!view && !view.knockout && !view.pending;
  // Faixas e chances do campeonato (cálculo pronto no servidor, compartilhado com a aba Chances)
  const { data: prog, error: progError } = useLeaguePrognosis<any>(comp?.leagueId, comp?.season, hasTable);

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

  // Chances: só com a tabela já em jogo e com o campeonato calculado pelo servidor
  const teams: any[] = grp?.teams ?? [];
  const me = teams.find((x) => x.id === teamId) ?? null;
  const series: PlayoffSeries[] = grp?.playoff?.series ?? [];
  const columns: ChanceColumn[] = me && !view.notStarted ? chanceColumns(zones, view.rows.length) : [];
  const chances: GridChances | null = columns.length ? { columns, dist: new Map(teams.map((x) => [x.id, x.dist])), promotion: playoffPromotion(series) } : null;
  const noChances = hasTable && sameLeague && (progError || (!!prog && !grp));
  const left = me ? (me.remaining as number) : null;
  const leftText = left == null ? null : left > 0 ? t("tabela.left", { count: left }) : t("tabela.finished");
  const fullName = `${competitionName(comp)} ${comp.season}`;
  const subtitle = [
    leftText,
    chances ? t("tabela.highlight", { club: clubDisplayName(teamName) }) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const cards = chances && me
    ? chanceCards(columns, me.position).map((c) => {
        // quem está na disputa de acesso: a chance real de subir pelo play-off, no lugar do "acesso direto"
        const promo = c.type === "up" && c.family === "access" ? chances.promotion.get(teamId) : undefined;
        return { column: c, index: columns.indexOf(c), value: pctText(chanceValue(c, me.dist, promo)), viaPlayoff: promo != null };
      })
    : [];

  const liveBadge = (testId: string, className?: string) =>
    view.live && (
      <p className={cn("flex items-center gap-2 text-[13px] font-bold uppercase tracking-[.08em] text-red-500", className)} data-testid={testId}>
        <span className="hc-blink inline-block h-2 w-2 rounded-full bg-red-500" /> {t("competitions.live")}
      </p>
    );

  const share = (className?: string) => (
    <ShareButton
      key={comp.leagueId}
      className={className}
      fileName={`heart-club-tabela-${(teamName || "time").toLowerCase().replace(/\s+/g, "-")}`}
      text={t("tabela.share_text", { club: clubDisplayName(teamName) })}
      card={(ref) => (
        <ShareCard
          ref={ref}
          club={{ id: teamId, name: teamName, logo: teamLogo }}
          title={fullName}
          leftText={leftText}
          match={view.focus}
          rows={view.rows}
          zones={zones}
          chances={chances}
          primary={primary}
          highlight={highlightBg(primary)}
        />
      )}
    />
  );

  return (
    <div className="space-y-4" data-testid="club-table">
      <CompetitionChips comps={tables.comps} selected={comp.leagueId} onSelect={onSelectComp} className="lg:hidden" />

      {/* Título no celular (no computador ele vai dentro do cartão da tabela) */}
      <div className={cn(hasTable && "lg:hidden")} data-testid="table-header">
        {liveBadge("table-live", "mb-1")}
        <h2 className="font-display text-[40px] font-extrabold uppercase leading-none">{t("tabela.title")}</h2>
        <div className="mt-1 flex items-center justify-between gap-3">
          <p className="min-w-0 text-[15px] leading-snug text-hc-muted" data-testid="table-subtitle">
            {subtitle}
          </p>
          {hasTable && share()}
        </div>
      </div>

      {!hasTable ? (
        <MatchOnlyCard match={view.focus} pending={view.pending} />
      ) : (
        <div className="flex flex-col gap-4 xl:grid xl:grid-cols-[minmax(0,1fr)_340px] xl:grid-rows-[auto_1fr] xl:items-start xl:gap-x-8">
          {cards.length > 0 && (
            <div className="xl:col-start-2 xl:row-start-1">
              <h3 className="mb-3 hidden font-display text-[24px] font-extrabold uppercase leading-none xl:block" data-testid="table-chances-title">
                {t("tabela.chances_of", { club: clubDisplayName(teamName) })}
              </h3>
              <ChanceCards cards={cards} className="xl:grid-cols-1" />
            </div>
          )}

          <div className="min-w-0 space-y-4 xl:col-start-1 xl:row-span-2 xl:row-start-1">
            {series.length > 0 && <PlayoffTable series={series} teams={teams} meTeamId={teamId} onOpenTeam={openTeam} />}

            {noChances && (
              <p className="rounded-card border border-white/[.07] bg-hc-surface p-4 text-[15px] text-hc-text-2" data-testid="table-no-chances">
                {t("chances.unsupported")}
              </p>
            )}

            <section className="overflow-hidden rounded-card-lg border border-white/[.07] bg-hc-surface py-3" data-testid="table-card">
              <div className="hidden items-center justify-between gap-4 px-4 pb-3 pt-1 lg:flex" data-testid="table-card-header">
                <h2 className="min-w-0 font-display text-[30px] font-extrabold uppercase leading-none">
                  {t("tabela.title")} · {fullName}
                </h2>
                <div className="flex flex-none items-center gap-4">
                  {liveBadge("table-live-wide")}
                  {leftText && <p className="text-[14px] text-hc-muted">{leftText}</p>}
                  {view.rows.length > 0 && share("!h-10 !text-[14px]")}
                </div>
              </div>
              {view.notStarted && (
                <p className="px-3 pb-2 text-[13px] text-hc-muted" data-testid="not-started-note">
                  {t("competitions.not_started_table")}
                </p>
              )}
              {view.group && <p className="px-3 pb-2 text-[13px] font-bold uppercase tracking-[.08em] text-hc-muted" data-testid="my-group">{view.group}</p>}
              {chances && (
                <p className="px-3 pb-1 text-right text-[13px] text-hc-muted lg:hidden" data-testid="table-swipe">
                  {t("tabela.swipe")}
                </p>
              )}
              <div className="no-scrollbar overflow-x-auto" data-testid="table-scroll">
                <StandingsGrid rows={view.rows} zones={zones} teamId={teamId} highlight={highlightBg(primary)} chances={chances} onOpenTeam={openTeam} />
              </div>
            </section>
          </div>

          <RulesCard
            key={comp.leagueId}
            leagueId={comp.leagueId}
            name={fullName}
            zones={zones}
            columns={chances?.columns ?? []}
            sims={grp?.meta?.sims ?? 0}
            className="xl:col-start-2 xl:row-start-2"
          />
        </div>
      )}
    </div>
  );
}
