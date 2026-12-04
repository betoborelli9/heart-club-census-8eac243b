/**
 * [CAMINHO]: src/hooks/useCompactOnScroll.ts
 * [MÓDULO]: Barra de baixo do celular que encolhe ao rolar para baixo e volta ao subir (como Safari e Instagram).
 * Regras: só encolhe depois de sair do topo e de rolar um pouco para baixo (não pisca com tremidas do dedo);
 * volta com uma subida curta, no topo, no fim da página (para alcançar o rodapé) e ao trocar de tela.
 * O "elástico" do iPhone (rolagem além do topo/fim) é ignorado. Ouve a rolagem passiva, no máximo 1 vez por quadro.
 */
import { useCallback, useEffect, useRef, useState } from "react";

export type CompactState = { compact: boolean; lastY: number; acc: number };

export const COMPACT_TOP = 64; // até aqui a barra fica sempre inteira
export const DOWN_PX = 12; // quanto rolar para baixo para encolher
export const UP_PX = 8; // quanto subir para voltar
export const BOTTOM_PX = 24; // perto do fim da página volta a ficar inteira

/** Um passo da regra (função pura, testada). acc soma a distância andada na direção atual. */
export function stepCompact(s: CompactState, rawY: number, maxY: number): CompactState {
  const y = Math.min(Math.max(rawY, 0), Math.max(maxY, 0)); // ignora o elástico do iPhone
  const dy = y - s.lastY;
  if (y <= COMPACT_TOP || maxY - y <= BOTTOM_PX) return { compact: false, lastY: y, acc: 0 };
  if (dy === 0) return s;
  // trocou de direção: recomeça a contar
  const acc = Math.sign(dy) === Math.sign(s.acc) ? s.acc + dy : dy;
  if (!s.compact && acc >= DOWN_PX) return { compact: true, lastY: y, acc: 0 };
  if (s.compact && acc <= -UP_PX) return { compact: false, lastY: y, acc: 0 };
  return { compact: s.compact, lastY: y, acc };
}

export function useCompactOnScroll(resetKey: unknown) {
  const [compact, setCompact] = useState(false);
  const state = useRef<CompactState>({ compact: false, lastY: 0, acc: 0 });

  const expand = useCallback(() => {
    state.current = { compact: false, lastY: window.scrollY, acc: 0 };
    setCompact(false);
  }, []);

  useEffect(() => {
    let frame = 0;
    const read = () => {
      frame = 0;
      const maxY = document.documentElement.scrollHeight - window.innerHeight;
      const next = stepCompact(state.current, window.scrollY, maxY);
      state.current = next;
      setCompact(next.compact);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(read);
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // trocou de tela: a barra volta inteira
  useEffect(() => {
    expand();
  }, [resetKey, expand]);

  return { compact, expand };
}
