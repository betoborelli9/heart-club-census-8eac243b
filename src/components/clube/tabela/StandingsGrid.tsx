/**
 * [CAMINHO]: src/components/clube/tabela/StandingsGrid.tsx
 * [MÓDULO]: A tabela de classificação (visual novo): posição, escudo e nome parados à esquerda; números rolando para o lado
 * no celular; subtítulo colorido antes de cada faixa e barra de 3 px na cor dela; linha do clube aberto destacada.
 * Depois dos números vêm as colunas de chance do campeonato (quando há cálculo).
 */
import { Fragment } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { chanceCell, chanceValue, type ChanceColumn, type StandingRow, type TableZone } from "@/lib/table-view";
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

/** Colunas de chance e os números de cada clube (id → distribuição de posição final; quem está no play-off, a chance de subir). */
export type GridChances = {
  columns: ChanceColumn[];
  dist: Map<number, number[]>;
  promotion: Map<number, number>;
};

/** Título curto de cada coluna: ACESSO · PO+ · CAI, TÍTULO · LIB+ · SUL+ · CAI… ("+" = soma as de cima). */
export function columnTitle(columns: ChanceColumn[], column: ChanceColumn, t: (k: string) => string): string {
  if (column.type === "title") return t("tabela.col_title");
  if (column.type === "drop") return t("tabela.col_drop");
  const short: Record<string, string> = { access: t("tabela.col_access"), playoff: "PO", lib: "LIB", sul: "SUL", ucl: "UCL", uel: "UEL", uecl: "UECL" };
  const base = short[column.family] ?? column.name.slice(0, 5).toUpperCase();
  return columns.indexOf(column) > 0 ? `${base}+` : base;
}

export default function StandingsGrid({
  rows,
  zones,
  teamId,
  highlight,
  stats = ALL_STATS,
  chances,
  onOpenTeam,
  forImage = false,
}: {
  rows: StandingRow[];
  zones: TableZone[];
  /** Clube aberto na página (linha destacada). */
  teamId: number;
  /** Fundo da linha do clube (cor opaca). */
  highlight: string;
  stats?: StatKey[];
  chances?: GridChances | null;
  onOpenTeam?: (teamId: number) => void;
  /** Para a imagem de compartilhar: sem rolagem, o nome ocupa a sobra e os escudos carregam na hora. */
  forImage?: boolean;
}) {
  const { t } = useTranslationApp();
  const zoneAt = (pos: number) => zones.find((z) => z.positions.includes(pos)) ?? null;
  const chanceCols = chances?.columns ?? [];
  const columns = 1 + stats.length + chanceCols.length;
  const head = "pb-2 pt-1 text-[12px] font-bold uppercase tracking-[.06em] text-hc-muted";
  const num = cn(forImage ? "h-10" : "h-12", "px-1 text-center text-[15px] tabular-nums");

  return (
    <table className="w-full border-separate border-spacing-0 text-left">
      <thead>
        <tr>
          <th className={cn(head, "pl-3 text-left", forImage ? "w-full" : "sticky left-0 z-20")} style={{ background: SURFACE }} data-testid="grid-head-team">
            <span className="inline-block w-7">#</span>
            {t("competitions.team_col")}
          </th>
          {stats.map((k) => (
            <th key={k} className={cn(head, "min-w-[32px] px-1 text-center")} data-testid="grid-head-stat">
              {STAT_HEAD[k]}
            </th>
          ))}
          {chanceCols.map((c) => (
            <th key={c.key} className={cn(head, "min-w-[54px] px-1.5 text-right last:pr-3")} style={{ color: c.color }} title={c.name} data-testid="grid-head-chance">
              {columnTitle(chanceCols, c, t)}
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
                      className={cn("inline-flex items-center gap-2 pl-3 text-[12px] font-extrabold uppercase tracking-[.08em]", !forImage && "sticky left-3", !zone.color && "text-hc-muted")}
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
                  className={cn("border-b border-white/[.05] pl-3 pr-1", forImage ? "h-10 w-full" : "sticky left-0 z-10 h-12 w-[168px] min-w-[168px] max-w-[168px] lg:w-[210px] lg:min-w-[210px] lg:max-w-[210px] lg:pr-2")}
                  style={{ background: bg, boxShadow: `${zone?.color ? `inset 3px 0 0 ${zone.color}, ` : ""}${forImage ? "0 0 0 0 transparent" : "10px 0 10px -10px rgba(0,0,0,.7)"}` }}
                  data-testid="grid-team-cell"
                >
                  <button
                    type="button"
                    onClick={() => r.teamId && onOpenTeam?.(r.teamId)}
                    className="flex w-full min-w-0 items-center gap-1.5 text-left lg:gap-2"
                  >
                    <span className={cn("w-5 flex-none text-[14px] font-bold tabular-nums", mine ? "text-hc-text" : "text-hc-muted")}>{r.position}</span>
                    <ClubLogo src={r.logo || undefined} alt={r.name} clubName={r.name} size="xs" className="!h-6 !w-6 shrink-0" loading={forImage ? "eager" : "lazy"} />
                    <span className={cn("line-clamp-2 min-w-0 break-words text-[14px] leading-tight", mine && "font-bold")}>{clubDisplayName(r.name)}</span>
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
                {chanceCols.map((c) => {
                  const dist = r.teamId ? chances!.dist.get(r.teamId) : undefined;
                  const p = chanceValue(c, dist, r.teamId ? chances!.promotion.get(r.teamId) : undefined);
                  const text = dist ? chanceCell(p) : "–";
                  const danger = c.type === "drop" && p >= 0.5;
                  return (
                    <td
                      key={c.key}
                      className={cn(num, "border-b border-white/[.05] px-1.5 text-right font-bold last:pr-3", text === "–" ? "text-hc-off" : danger ? "text-hc-red" : "text-hc-text-2")}
                      style={mine ? { background: bg } : undefined}
                      data-testid="cell-chance"
                    >
                      {text}
                    </td>
                  );
                })}
              </tr>
            </Fragment>
          );
        })}
      </tbody>
    </table>
  );
}
