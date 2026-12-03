/**
 * [CAMINHO]: src/hooks/useSlidingIndicator.ts
 * [MÓDULO]: Fundo de aba/link que DESLIZA até o item ativo (menu do computador, abas, segmentados).
 * Uso: const { ref, style, ready } = useSlidingIndicator(chaveDoAtivo);
 *   <div ref={ref} className="relative ..."> <span className={cn("hc-slide-ind ...", ready && "hc-slide-ind-anim")} style={style}/> ...itens com data-active="true" no ativo </div>
 * Na 1ª pintura o fundo já nasce no lugar (sem animar); depois cada troca desliza. Remede quando o tamanho muda (fonte, tela).
 */
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";

export function useSlidingIndicator<T extends HTMLElement = HTMLDivElement>(activeKey: unknown) {
  const ref = useRef<T>(null);
  const [box, setBox] = useState<{ x: number; y: number; w: number; h: number } | null>(null);
  const [ready, setReady] = useState(false);

  const measure = useCallback(() => {
    const root = ref.current;
    if (!root) return;
    const el = root.querySelector<HTMLElement>('[data-active="true"]');
    if (!el || el.offsetWidth === 0) {
      // sem item ativo, ou sem layout (aba escondida, testes): o item ativo pinta o próprio fundo
      setBox(null);
      return;
    }
    const next = { x: el.offsetLeft, y: el.offsetTop, w: el.offsetWidth, h: el.offsetHeight };
    setBox((p) => (p && p.x === next.x && p.y === next.y && p.w === next.w && p.h === next.h ? p : next));
  }, []);

  useLayoutEffect(() => {
    measure();
  }, [activeKey, measure]);

  useEffect(() => {
    const root = ref.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(root);
    Array.from(root.children).forEach((c) => ro.observe(c));
    (document as any).fonts?.ready?.then?.(measure);
    return () => ro.disconnect();
  }, [measure]);

  useEffect(() => {
    if (!box || ready) return;
    const id = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(id);
  }, [box, ready]);

  const style: CSSProperties = box
    ? { transform: `translate(${box.x}px, ${box.y}px)`, width: box.w, height: box.h, top: 0, opacity: 1 }
    : { opacity: 0, width: 0, height: 0, top: 0 };
  return { ref, style, ready, measured: !!box };
}
