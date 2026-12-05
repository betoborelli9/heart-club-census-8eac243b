/**
 * [CAMINHO]: src/lib/keep-menu-in-view.ts
 * [MÓDULO]: Troca de aba/filtro DENTRO da página (não é troca de página): a tela fica onde está.
 * Padrão das abas (Material, Apple, Instagram/YouTube): só o conteúdo abaixo do menu troca; a página não volta ao topo.
 * Única exceção: o menu já saiu da tela por cima (o torcedor rolou fundo no conteúdo). Aí a página desliza
 * suave só até o menu encostar no topo, para a aba nova começar à vista (nunca até o topo da página).
 */
export function keepMenuInView(menu: Element | null | undefined, gap = 12) {
  if (!menu || typeof window === "undefined") return;
  const top = menu.getBoundingClientRect().top;
  if (top >= 0) return; // menu à vista: não mexe na rolagem
  const reduce = !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  window.scrollTo({ top: Math.max(0, window.scrollY + top - gap), left: 0, behavior: reduce ? "auto" : "smooth" });
}
