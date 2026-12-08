/**
 * [CAMINHO]: src/components/clube/ChancesHowDialog.tsx
 * [MÓDULO]: Janela "Como calculamos" das chances — a mesma na aba Chances e na aba Tabela.
 */
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useTranslationApp } from "@/hooks/useTranslationApp";

export default function ChancesHowDialog({
  open,
  onOpenChange,
  sims,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Quantas vezes o campeonato foi simulado. */
  sims: number;
}) {
  const { t, language } = useTranslationApp();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto border-white/10 bg-hc-surface text-hc-text" data-testid="how-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-[26px] font-extrabold uppercase">{t("chances.how_title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("chances.how_title")}</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed text-hc-text-2">
          <li>{t("chances.how_1")}</li>
          <li>{t("chances.how_2", { sims: sims.toLocaleString(language) })}</li>
          <li>{t("chances.how_3")}</li>
          <li>{t("chances.how_4")}</li>
          <li>{t("chances.how_5")}</li>
        </ol>
        <p className="rounded-xl bg-hc-surface-2 p-3 text-[14px] font-semibold text-hc-text-2">{t("chances.how_6")}</p>
      </DialogContent>
    </Dialog>
  );
}
