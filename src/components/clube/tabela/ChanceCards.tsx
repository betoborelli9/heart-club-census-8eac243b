/**
 * [CAMINHO]: src/components/clube/tabela/ChanceCards.tsx
 * [MÓDULO]: Os três cartões de chance do clube na aba "Tabela" (faixa de cima · faixa do meio · rebaixamento).
 */
import { useTranslationApp } from "@/hooks/useTranslationApp";
import type { ChanceColumn } from "@/lib/table-view";
import { cn } from "@/lib/utils";

export type ChanceCard = {
  column: ChanceColumn;
  /** Posição da coluna na tabela (0 = a de cima). */
  index: number;
  value: string;
  /** A chance é de subir pelo play-off (o clube já está na disputa). */
  viaPlayoff?: boolean;
};

export default function ChanceCards({ cards, className }: { cards: ChanceCard[]; className?: string }) {
  const { t } = useTranslationApp();

  const label = ({ column, index, viaPlayoff }: ChanceCard) => {
    if (viaPlayoff) return t("chances.po_summary_title");
    if (column.type === "title") return t("tabela.card_title");
    if (column.type === "drop") return t("tabela.card_drop");
    const known: Record<string, string> = {
      access: t("tabela.card_access"),
      playoff: t("tabela.card_playoff"),
      lib: "Libertadores",
      sul: "Sul-Americana",
      ucl: "Champions League",
      uel: "Europa League",
      uecl: "Conference League",
    };
    const zone = known[column.family] ?? column.name;
    return index > 0 ? t("tabela.card_better", { zone }) : zone;
  };

  const range = ({ column, index }: ChanceCard) => {
    const a = column.positions[0];
    const b = column.positions[column.positions.length - 1];
    if (column.type !== "drop" && index > 0) return t("tabela.pos_upto", { b });
    if (a === b) return t("tabela.pos_one", { a });
    return t(b - a === 1 ? "tabela.pos_two" : "tabela.pos_range", { a, b });
  };

  return (
    <div className={cn("grid grid-cols-3 gap-2 lg:gap-2.5", className)} data-testid="table-cards">
      {cards.map((c) => (
        <div key={c.column.key} className="flex min-w-0 flex-col rounded-[20px] border border-white/[.08] bg-hc-surface px-2 py-3 lg:p-4" data-testid="table-card-chance">
          <p className="break-words text-[10px] font-extrabold uppercase leading-tight tracking-[.02em] lg:text-[11px] lg:tracking-[.06em]" style={{ color: c.column.color === "#F5F5F5" ? undefined : c.column.color }}>
            {label(c)}
          </p>
          <p className="mt-auto pt-1 font-display text-[38px] font-extrabold leading-none tabular-nums">{c.value}</p>
          <p className="mt-1 text-[13px] text-hc-muted">{range(c)}</p>
        </div>
      ))}
    </div>
  );
}
