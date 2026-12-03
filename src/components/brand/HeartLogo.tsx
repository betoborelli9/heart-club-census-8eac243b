/**
 * [CAMINHO]: src/components/brand/HeartLogo.tsx
 * [MÓDULO]: Logo do design novo: só o coração (SVG nítido em qualquer tamanho) e, opcional, o nome "HEART CLUB" em Barlow 800.
 * Substitui o logo antigo de 1000 px com texto, que ficava ilegível no cabeçalho.
 */
import mark from "@/assets/heart-club-mark.svg";

export function HeartLogo({ size = 34, withName = false, className = "" }: { size?: number; withName?: boolean; className?: string }) {
  return (
    <span className={`inline-flex items-center gap-2 ${className}`} data-testid="heart-logo">
      <img src={mark} alt={withName ? "" : "Heart Club"} width={size} height={size} style={{ width: size, height: size }} />
      {withName && <span className="font-display text-2xl font-extrabold uppercase leading-none tracking-[.01em] text-hc-text">Heart Club</span>}
    </span>
  );
}
