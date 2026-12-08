/**
 * [CAMINHO]: src/components/BrandIcons.tsx
 * [MÓDULO]: Ícones de marcas usados nos botões de compartilhar (as cores oficiais ficam em hc-tokens.css e index.css).
 */

/** WhatsApp (marca) em traço, do mesmo tamanho dos ícones lucide. */
export function WhatsAppIcon({ className = "h-5 w-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M3.5 20.5l1.3-4.1A8.5 8.5 0 1 1 8 19.6z" />
      <path d="M9 8.6c0 3.3 3 6.4 6.4 6.4l1.1-1.3-1.9-.9-.8.8c-1.1-.4-2.3-1.6-2.8-2.8l.8-.8-.9-1.9z" />
    </svg>
  );
}
