/**
 * [CAMINHO]: src/components/InviteKindPicker.tsx
 * [MÓDULO]: Escolha do convite: "Para qualquer amigo" (neutro, sem clube) ou "Para quem torce pelo mesmo time".
 * Só aparece quando o torcedor tem time do coração.
 */
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { cn } from "@/lib/utils";
import type { InviteKind } from "@/lib/invite-message";

interface Props {
  kind: InviteKind;
  onChange: (k: InviteKind) => void;
  className?: string;
}

export default function InviteKindPicker({ kind, onChange, className }: Props) {
  const { t } = useTranslationApp();
  const opt = (value: InviteKind, label: string) => {
    const on = kind === value;
    return (
      <button
        type="button"
        role="radio"
        aria-checked={on}
        onClick={() => onChange(value)}
        data-testid={`invite-kind-${value}`}
        className={cn(
          "hc-press min-h-[44px] flex-1 rounded-full px-3 py-2 text-[13px] font-bold leading-tight",
          on ? "bg-hc-orange text-hc-bg" : "bg-white/[.06] text-white/70",
        )}
      >
        {label}
      </button>
    );
  };
  return (
    <div className={className}>
      <p className="mb-1.5 text-[12px] font-semibold text-white/60">{t("invite_share.opt_label")}</p>
      <div role="radiogroup" aria-label={t("invite_share.opt_label")} className="flex gap-2">
        {opt("neutral", t("invite_share.opt_neutral"))}
        {opt("club", t("invite_share.opt_club"))}
      </div>
    </div>
  );
}
