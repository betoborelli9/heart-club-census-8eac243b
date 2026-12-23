/**
 * [CAMINHO]: src/components/censo/StepHead.tsx
 * [MÓDULO]: Topo do cartão de cada pergunta do censo: "Etapa 2 de 5", Voltar (quando há para onde), ícone, título e o porquê.
 */
import { ArrowLeft, type LucideIcon } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";

export default function StepHead({ label, icon: Icon, title, why, onBack }: { label: string; icon: LucideIcon; title: string; why?: string; onBack?: () => void }) {
  const { t } = useTranslationApp();
  return (
    <>
      <div className="flex min-h-8 items-center justify-between gap-3">
        <p className="text-[13px] font-semibold text-hc-muted" data-testid="censo-passo">{label}</p>
        {onBack && (
          <button type="button" onClick={onBack} className="hc-press -my-2 -mr-2 flex h-11 items-center gap-1.5 rounded-full px-3 text-[14px] font-semibold text-hc-text-2" data-testid="censo-voltar">
            <ArrowLeft className="h-4 w-4" aria-hidden /> {t("censo.back")}
          </button>
        )}
      </div>
      {/* ícone preso no alto: com título de duas linhas ele não é espremido nem sai do lugar */}
      <div className="mt-2 flex items-start gap-3">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange"><Icon className="h-5 w-5" aria-hidden /></span>
        <h2 className="flex min-h-11 min-w-0 flex-1 items-center font-display text-[25px] font-bold uppercase leading-tight" data-testid="censo-titulo">{title}</h2>
      </div>
      {why && <p className="mt-3 text-[15px] leading-snug text-hc-text-2" data-testid="censo-porque">{why}</p>}
    </>
  );
}
