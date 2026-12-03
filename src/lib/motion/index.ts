/**
 * [CAMINHO]: src/lib/motion/index.ts
 * [MÓDULO]: Liga o ajudante de movimento do design (hc-motion.js) ao React.
 * O hc-motion.js só observa os elementos que existem quando a página abre; no React as telas montam depois,
 * então um MutationObserver chama HCMotion.observe() sempre que entra conteúdo novo (agrupado por quadro).
 * Respeita "reduzir movimento": nesse caso o hc-motion.js não liga nada e tudo aparece pronto.
 */
import "./hc-motion.js";

type HCMotionApi = {
  enabled: boolean;
  observe: (root?: ParentNode) => void;
  update: (el: Element, text: string) => void;
  celebrate: (el: Element) => void;
};

declare global {
  interface Window {
    HCMotion?: HCMotionApi;
  }
}

export function startMotion() {
  const api = window.HCMotion;
  if (!api || !api.enabled || typeof MutationObserver === "undefined") return;
  let scheduled = false;
  const mo = new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      api.observe();
    });
  });
  mo.observe(document.body, { childList: true, subtree: true });
}

export const motion = {
  update: (el: Element | null, text: string) => el && window.HCMotion?.update(el, text),
  celebrate: (el: Element | null) => el && window.HCMotion?.celebrate(el),
};
