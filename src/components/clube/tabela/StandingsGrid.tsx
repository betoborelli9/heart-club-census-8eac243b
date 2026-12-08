/**
 * [CAMINHO]: src/components/clube/tabela/StandingsGrid.tsx
 * [MÓDULO]: A tabela de classificação (visual novo): posição, escudo e nome parados à esquerda; números rolando para o lado
 * no celular; subtítulo colorido antes de cada faixa e barra de 3 px na cor dela; linha do clube aberto destacada.
 */
import { Fragment } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import type { StandingRow, TableZone } from "@/lib/table-view";
import { cn } from "@/lib/utils";

export type StatKey = "p" | "j" | "v" | "e" | "d" | "gp" | "gc" | "sg";
export const ALL_STATS: StatKey[] = ["p", "j", "v", "e", "d", "gp", "gc", "sg"];
const STAT_HEAD: Record<StatKey, string> = { p: "P", j: "J", v: "V", e: "E", d: "D", gp: "GP", gc: "GC", sg: "SG" };

const statValue = (r: StandingRow, k: StatKey) => {
  const sg = r.goalsDiff ?? 0;
  if (k === "sg") return sg > 0 ? `+${sg}` : String(sg);
  const v = { p: r.points, j: r.played, v: r.win, e: r.draw, d: r.lose, gp: r.goalsFor, gc: r.goalsAgainst }[k];
  return String(v ?? 0);
};

const SURFACE = "#151517";

export default function StandingsGrid({
  rows,
  zones,
  teamId,
  highlight,
  stats = ALL_STATS,
  onOpenTeam,
}: {
  rows: StandingRow[];
  zones: TableZone[];
  /** Clube aberto na página (linha destacada). */
  teamId: number;
  /** Fundo da linha do clube (cor opaca). */
  highlight: string;
  stats?: StatKey[];
  onOpenTeam?: (teamId: number) => void;
}) {
  const { t } = useTranslationApp();
  const zoneAt = (pos: number) => zones.find((z) => z.positions.includes(pos)) ?? null;
  const columns = 1 + stats.length;
  const head = "pb-2 pt-1 text-[12px] font-bold uppercase tracking-[.06em] text-hc-muted";
  const num = "h-12 px-1 text-center text-[15px] tabular-nums";

  return (
    <table className="w-full border-separate border-spacing-0 text-left">
      <thead>
        <tr>
          <th className={cn(head, "sticky left-0 z-20 pl-3 text-left")} style={{ background: SURFACE }} data-testid="grid-head-team">
            <span className="inline-block w-7">#</span>
            {t("competitions.team_col")}
          </th>
          {stats.map((k) => (
            <th key={k} className={cn(head, "min-w-[32px] px-1 text-center")} data-testid="grid-head-stat">
              {STAT_HEAD[k]}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((r, i) => {
          const zone = zoneAt(r.position);
          const firstOfZone = !!zone && (i === 0 || zoneAt(rows[i - 1].position)?.key !== zone.key);
          const mine = r.teamId === teamId;
          const bg = mine ? highlight : SURFACE;
          return (
            <Fragment key={`${r.teamId ?? r.name}-${r.position}`}>
              {firstOfZone && zone && (
                <tr data-testid="zone-head">
                  <td colSpan={columns} className="pb-1.5 pt-3">
                    <span
                      className={cn("sticky left-3 inline-flex items-center gap-2 pl-3 text-[12px] font-extrabold uppercase tracking-[.08em]", !zone.color && "text-hc-muted")}
                      style={zone.color ? { color: zone.color } : undefined}
                    >
                      {zone.color && <span className="h-2 w-2 flex-none rounded-full" style={{ background: zone.color }} aria-hidden />}
                      {zone.name}
                    </span>
                  </td>
                </tr>
              )}
              <tr data-testid="grid-row" data-team-id={r.teamId} data-mine={mine ? "true" : undefined}>
                <td
                  className="sticky left-0 z-10 h-12 w-[168px] min-w-[168px] max-w-[168px] border-b border-white/[.05] pl-3 pr-2 lg:w-[210px] lg:min-w-[210px] lg:max-w-[210px]"
                  style={{ background: bg, boxShadow: `${zone?.color ? `inset 3px 0 0 ${zone.color}, ` : ""}10px 0 10px -10px rgba(0,0,0,.7)` }}
                  data-testid="grid-team-cell"
                >
                  <button
                    type="button"
                    onClick={() => r.teamId && onOpenTeam?.(r.teamId)}
                    className="flex w-full min-w-0 items-center gap-2 text-left"
                  >
                    <span className={cn("w-5 flex-none text-[14px] font-bold tabular-nums", mine ? "text-hc-text" : "text-hc-muted")}>{r.position}</span>
                    <ClubLogo src={r.logo || undefined} alt={r.name} clubName={r.name} size="xs" className="!h-6 !w-6 shrink-0" />
                    <span className={cn("min-w-0 truncate text-[14px] leading-tight", mine && "font-bold")}>{clubDisplayName(r.name)}</span>
                    {r.isLive && <span className="h-1.5 w-1.5 flex-none animate-pulse rounded-full bg-red-500" title={t("competitions.live")} data-testid="grid-live" />}
                  </button>
                </td>
                {stats.map((k) => (
                  <td
                    key={k}
                    className={cn(num, "border-b border-white/[.05]", k === "p" ? "font-extrabold text-hc-text" : "text-hc-text-2")}
                    style={mine ? { background: bg } : undefined}
                    data-testid={`cell-${k}`}
                  >
                    {statValue(r, k)}
                  </td>
                ))}
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
