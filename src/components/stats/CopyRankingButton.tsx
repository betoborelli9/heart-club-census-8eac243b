/**
 * [CAMINHO]: src/components/stats/CopyRankingButton.tsx
 * [MÓDULO]: Botão "Copiar ranking" da página Ranking: um toque copia o texto de quem está na frente, pronto para
 * colar no WhatsApp. Só laranja, branco e cinza (identidade do app).
 */
import { useEffect, useRef, useState } from "react";
import { Check, Copy } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { cn } from "@/lib/utils";

/** Copia o texto; se o navegador não deixar, usa a cópia antiga por um campo escondido. */
export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.cssText = "position:fixed;top:0;left:-9999px;opacity:0";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      area.remove();
      return ok;
    } catch {
      return false;
    }
  }
}

export default function CopyRankingButton({ getText, className, label, sub }: { getText: () => string; className?: string; label?: string; sub?: string }) {
  const { t } = useTranslationApp();
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const ok = await copyText(getText());
    setState(ok ? "done" : "fail");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 2500);
  };

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      className={cn(
        "hc-press inline-flex h-10 flex-none items-center gap-2 rounded-full border px-4 text-[15px] font-semibold transition-colors",
        state === "done" ? "border-hc-orange bg-hc-orange text-white" : "border-white/[.14] bg-hc-surface-2 text-hc-text",
        className,
      )}
      data-testid="rank-copy"
      aria-live="polite"
    >
      {state === "done" ? <Check className="h-[18px] w-[18px]" aria-hidden /> : <Copy className="h-[18px] w-[18px] text-hc-orange-text" aria-hidden />}
      <span className="min-w-0 max-w-full leading-tight">
        <span className="block">{state === "done" ? t("ranking.copy.done") : state === "fail" ? t("ranking.copy.fail") : label ?? t("ranking.copy.btn")}</span>
        {sub && <span className={cn("block text-[12px] font-medium", state === "done" ? "opacity-90" : "text-hc-muted")}>{sub}</span>}
      </span>
    </button>
  );
}
