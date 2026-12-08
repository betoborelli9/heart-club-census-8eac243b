/**
 * [CAMINHO]: src/components/clube/tabela/RulesCard.tsx
 * [MÓDULO]: Cartão "Regras de acesso" embaixo da tabela (no computador, à direita): legenda das cores e das siglas, como ler
 * as colunas de chance, "Como calculamos" e, nas ligas que têm texto em leagueRules.ts, o regulamento completo em "Ver ›".
 */
import { useState } from "react";
import { getLeagueRules } from "@/data/leagueRules";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import ChancesHowDialog from "@/components/clube/ChancesHowDialog";
import type { ChanceColumn, TableZone } from "@/lib/table-view";
import { cn } from "@/lib/utils";
import { columnTitle } from "./StandingsGrid";

export default function RulesCard({
  leagueId,
  name,
  zones,
  columns,
  sims,
  className,
}: {
  leagueId: number;
  /** Campeonato e temporada, ex.: "Série B 2026". */
  name: string;
  zones: TableZone[];
  /** Colunas de chance que a tabela está mostrando (vazio = sem cálculo). */
  columns: ChanceColumn[];
  sims: number;
  className?: string;
}) {
  const { t } = useTranslationApp();
  const [open, setOpen] = useState(false);
  const [howOpen, setHowOpen] = useState(false);
  const rules = getLeagueRules(leagueId);
  const legend = zones.filter((z) => z.color);

  // A segunda coluna em diante é "ou melhor": já soma as de cima
  const second = columns.length > 1 && columns[1].type === "up" ? columns[1] : null;
  const first = second ? columns[0] : null;
  const sum = second && first
    ? t("tabela.sum", { col: columnTitle(columns, second, t), zone: first.type === "title" ? t("tabela.card_title") : first.name })
    : null;

  return (
    <section className={cn("rounded-card border border-white/[.08] bg-hc-surface p-4 lg:p-5", className)} data-testid="rules-card">
      <div className="flex items-start justify-between gap-3">
        <h3 className="min-w-0 text-[16px] font-bold leading-snug">
          <span aria-hidden>📘 </span>
          {t("tabela.rules_title", { name })}
        </h3>
        {rules && (
          <button type="button" onClick={() => setOpen((v) => !v)} aria-expanded={open} className="flex-none text-[15px] font-semibold text-hc-orange-text" data-testid="rules-toggle">
            {open ? t("tabela.rules_close") : `${t("tabela.rules_open")} ›`}
          </button>
        )}
      </div>

      {legend.length > 0 && (
        <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1.5" data-testid="rules-legend">
          {legend.map((z) => (
            <li key={z.key} className="flex items-center gap-1.5 text-[14px] text-hc-text-2">
              <span className="h-2.5 w-2.5 flex-none rounded-[3px]" style={{ background: z.color ?? undefined }} aria-hidden />
              {z.name}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 text-[13px] leading-relaxed text-hc-muted" data-testid="rules-text">
        {t("tabela.abbr")}.
        {columns.length > 0 && (
          <>
            {sum ? ` ${sum}` : ""} {t("tabela.estimate")}{" "}
            <button type="button" onClick={() => setHowOpen(true)} className="font-semibold text-hc-orange-text" data-testid="rules-how">
              {t("chances.how_btn")}
            </button>
          </>
        )}
      </p>

      {rules && open && (
        <div className="mt-4 space-y-3 border-t border-white/[.08] pt-4" data-testid="rules-full">
          <p className="text-[13px] font-extrabold uppercase tracking-[.06em] text-hc-orange-text">{rules.rulesTitle}</p>
          {rules.sections.map((sec) => (
            <div key={sec.title} className="space-y-1">
              <p className="text-[14px] font-bold">{sec.title}</p>
              {sec.body && <p className="break-words text-[14px] leading-relaxed text-hc-text-2">{sec.body}</p>}
              {sec.bullets && sec.bullets.length > 0 && (
                <ul className="list-disc space-y-1 pl-5 text-[14px] leading-relaxed text-hc-text-2">
                  {sec.bullets.map((b) => (
                    <li key={b}>{b}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      )}

      <ChancesHowDialog open={howOpen} onOpenChange={setHowOpen} sims={sims} />
    </section>
  );
}
