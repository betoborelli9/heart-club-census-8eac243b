/**
 * [CAMINHO]: src/components/clube/tabela/ShareButton.tsx
 * [MÓDULO]: Botão "Compartilhar" da Tabela. Mesmo funcionamento do antigo (html-to-image → imagem → menu de compartilhar
 * do celular; no computador, baixa o arquivo). O cartão é desenhado fora da tela só enquanto a imagem é feita.
 */
import { useEffect, useRef, useState, type ReactNode, type Ref } from "react";
import { createPortal } from "react-dom";
import { toPng } from "html-to-image";
import { Loader2, Share2 } from "lucide-react";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { cn } from "@/lib/utils";

const BLANK = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Espera os escudos e a logo carregarem (sem travar se algum falhar). Olha os que estão no cartão a cada instante,
 * porque o escudo pode ser trocado por um melhor no meio do caminho.
 */
async function imagesReady(node: HTMLElement) {
  const end = Date.now() + 4000;
  do await wait(120);
  while (Date.now() < end && Array.from(node.querySelectorAll("img")).some((img) => !img.complete));
  await document.fonts?.ready;
}

export default function ShareButton({
  fileName,
  text,
  card,
  className,
  label,
  sub,
}: {
  /** Nome do arquivo, sem extensão. */
  fileName: string;
  /** Texto que acompanha a imagem. */
  text: string;
  /** O cartão que vira imagem (recebe o ref do elemento a fotografar). */
  card: (ref: Ref<HTMLDivElement>) => ReactNode;
  className?: string;
  /** Nome do botão no lugar de "Compartilhar". */
  label?: string;
  /** Segunda linha, menor. */
  sub?: string;
}) {
  const { t } = useTranslationApp();
  const { toast } = useToast();
  const [making, setMaking] = useState(false);
  // o celular recusou abrir o menu porque a imagem demorou: ela fica pronta e o próximo toque envia
  const [ready, setReady] = useState<File | null>(null);
  const node = useRef<HTMLDivElement>(null);

  const fail = (e: unknown) => {
    if ((e as { name?: string })?.name === "AbortError") return; // a pessoa fechou o menu
    console.error("[Tabela] compartilhar falhou:", e);
    toast({ variant: "destructive", title: t("competitions.share_error_title"), description: t("competitions.share_error_desc") });
  };

  const send = (file: File) => navigator.share({ files: [file], title: "Heart Club", text });

  useEffect(() => {
    if (!making) return;
    let cancelled = false;
    (async () => {
      try {
        const el = node.current;
        if (!el) return;
        await imagesReady(el);
        const dataUrl = await toPng(el, { pixelRatio: 2, cacheBust: true, backgroundColor: "#0B0B0C", width: el.scrollWidth, height: el.scrollHeight, imagePlaceholder: BLANK });
        if (cancelled) return;
        const blob = await (await fetch(dataUrl)).blob();
        const file = new File([blob], `${fileName}.png`, { type: "image/png" });
        if (navigator.canShare?.({ files: [file] })) {
          try {
            await send(file);
          } catch (e) {
            if ((e as { name?: string })?.name !== "NotAllowedError") throw e;
            setReady(file);
          }
        } else {
          const a = document.createElement("a");
          a.href = dataUrl;
          a.download = file.name;
          a.click();
        }
      } catch (e) {
        fail(e);
      } finally {
        if (!cancelled) setMaking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
    // a imagem é feita uma vez por toque
  }, [making]); // eslint-disable-line react-hooks/exhaustive-deps

  const onClick = () => {
    if (ready) {
      send(ready).then(() => setReady(null), fail);
      return;
    }
    setMaking(true);
  };

  return (
    <>
      <button
        type="button"
        onClick={onClick}
        disabled={making}
        className={cn("hc-press hc-btn-primary inline-flex h-12 flex-none items-center gap-2.5 rounded-full bg-hc-orange px-5 text-[15px] font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,.35)] disabled:opacity-70", className)}
        data-testid="table-share"
      >
        {making ? <Loader2 className="h-[18px] w-[18px] animate-spin" aria-hidden /> : <Share2 className="h-[18px] w-[18px]" aria-hidden />}
        {sub ? (
          <span className="min-w-0 max-w-full leading-tight">
            <span className="block">{making ? t("tabela.share_making") : ready ? t("tabela.share_send") : label ?? t("tabela.share")}</span>
            <span className="block text-[12px] font-medium opacity-90">{sub}</span>
          </span>
        ) : making ? t("tabela.share_making") : ready ? t("tabela.share_send") : label ?? t("tabela.share")}
      </button>
      {making &&
        createPortal(
          <div aria-hidden className="pointer-events-none fixed top-0" style={{ left: -10000 }}>
            {card(node)}
          </div>,
          document.body,
        )}
    </>
  );
}
