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

/**
 * Entrada em cascata automática: os cartões grandes das telas (rounded-card-lg, rounded-hero) sobem 14px e aparecem
 * quando entram na tela, um depois do outro. Só o cartão de FORA anima (cartão dentro de cartão não repete o efeito).
 * Fica fora: o que está em modal/painel flutuante e o que já foi marcado à mão com .hc-reveal.
 */
const AUTO_SELECTOR = "main .rounded-card-lg, main .rounded-hero";
export function autoReveal(root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(AUTO_SELECTOR).forEach((el) => {
    if (el.hasAttribute("data-hc-auto") || el.classList.contains("hc-reveal")) return;
    el.setAttribute("data-hc-auto", "");
    if (el.parentElement?.closest("[data-hc-auto], .hc-reveal")) return; // dentro de outro cartão animado
    // em modal/painel, mapa, ou em bloco que já tem animação própria de troca (data-hc-no-reveal, .hc-day-swap)
    if (el.closest('[role="dialog"], [data-radix-popper-content-wrapper], .leaflet-container, [data-hc-no-reveal], .hc-day-swap')) return;
    el.classList.add("hc-reveal");
  });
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
      autoReveal();
      api.observe();
    });
  });
  mo.observe(document.body, { childList: true, subtree: true });
}

export const motion = {
  update: (el: Element | null, text: string) => el && window.HCMotion?.update(el, text),
  celebrate: (el: Element | null) => el && window.HCMotion?.celebrate(el),
};
