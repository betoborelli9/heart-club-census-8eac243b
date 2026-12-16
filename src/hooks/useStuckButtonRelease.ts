/**
 * [CAMINHO]: src/hooks/useStuckButtonRelease.ts
 * [MÓDULO]: Solta o botão "Continuar com Google" que ficaria girando para sempre.
 * Dois casos: (1) o torcedor volta da tela do Google e o navegador devolve a página como estava, com o botão travado;
 * (2) a internet está fraca ou caiu e a tela do Google não abre.
 */
import { useEffect, useRef } from "react";

export const STUCK_AFTER_MS = 12000;

export function useStuckButtonRelease(busy: boolean, release: (reason: "back" | "slow") => void, ms: number = STUCK_AFTER_MS) {
  const latest = useRef(release);
  latest.current = release;

  useEffect(() => {
    if (!busy) return;
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) latest.current("back");
    };
    const timer = window.setTimeout(() => latest.current("slow"), ms);
    window.addEventListener("pageshow", onPageShow);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pageshow", onPageShow);
    };
  }, [busy, ms]);
}
