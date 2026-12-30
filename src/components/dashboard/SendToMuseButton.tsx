/**
 * [CAMINHO]: src/components/dashboard/SendToMuseButton.tsx
 * [MÓDULO]: "Enviar ao Muse": copia o texto e, no celular, abre a lista de aplicativos para escolher. Se fechar a
 * lista, o texto continua copiado, é só colar.
 */
import { useEffect, useRef, useState } from "react";
import { Check, Send } from "lucide-react";
import { copyText } from "@/components/stats/CopyRankingButton";

export default function SendToMuseButton({ getText }: { getText: () => string }) {
  const [state, setState] = useState<"idle" | "done" | "fail">("idle");
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => () => clearTimeout(timer.current), []);

  const onClick = async () => {
    const text = getText();
    const copied = await copyText(text);
    let shared = false;
    if (navigator.share && window.matchMedia?.("(pointer: coarse)").matches) {
      try {
        await navigator.share({ text });
        shared = true;
      } catch {
        /* fechou a lista de aplicativos: o texto já está copiado */
      }
    }
    setState(copied || shared ? "done" : "fail");
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState("idle"), 4000);
  };

  return (
    <button
      type="button"
      onClick={() => void onClick()}
      className="mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full bg-primary px-4 text-[14px] font-bold text-white"
      data-testid="enviar-muse"
      aria-live="polite"
    >
      {state === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Send className="h-4 w-4" aria-hidden />}
      {state === "done" ? "Copiado! É só colar no Muse" : state === "fail" ? "Não copiou, toque de novo" : "Enviar ao Muse"}
    </button>
  );
}
