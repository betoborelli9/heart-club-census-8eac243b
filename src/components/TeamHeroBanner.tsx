/**
 * [CAMINHO]: src/components/TeamHeroBanner.tsx
 * [MÓDULO]: Banner do time (visual novo) — Painel, Ranking e Embaixador usam o mesmo.
 * Fundo na cor principal do time, cantos arredondados, escudo num círculo branco e 3 listras diagonais nas cores secundárias:
 * bem deitadas (~38°), coladas (13 px de largura, 7 px de vão), saindo da lateral direita e descendo até o fim do banner. As
 * listras ficam ATRÁS do texto: o bloco é puxado para a direita e nunca passa por cima de texto.
 */
import type { ReactNode } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import { stripePolygons, type TeamPalette } from "@/lib/team-palette";

// listras em tamanho real (13 px de largura, 7 de vão), coladas na lateral direita e no fim do banner; começam mais ou menos aos 64% da largura
const POLYS = stripePolygons(280, 200, 150);

export function TeamStrip({ palette, className = "" }: { palette: TeamPalette; className?: string }) {
  return (
    <div className={`flex h-[6px] w-full ${className}`} data-testid="team-strip">
      {palette.strip.map((c, i) => (
        <span key={i} className="flex-1" style={{ backgroundColor: c }} />
      ))}
    </div>
  );
}

/**
 * As 3 listras diagonais do time (regra do dono: TODO cartão/banner de clube leva as 3 listras — time bicolor, tricolor ou
 * de 4 cores mostra as suas cores secundárias, uma por listra). Ficam no canto de baixo à direita, atrás do texto.
 * O pai precisa ser `relative overflow-hidden` e o conteúdo, `relative z-10`.
 */
export function TeamStripes({ palette, testId = "team-stripes", className = "" }: { palette: TeamPalette; testId?: string; className?: string }) {
  return (
    <svg
      viewBox="0 0 280 200"
      width={280}
      height={200}
      preserveAspectRatio="none"
      aria-hidden="true"
      className={`pointer-events-none absolute bottom-0 right-0 ${className}`}
      data-testid={testId}
    >
      {POLYS.map((pts, i) => (
        <polygon key={i} points={pts} fill={palette.stripes[i]} />
      ))}
    </svg>
  );
}

export type BannerStat = { label: string; value: string };

export function TeamHeroBanner({
  palette,
  clubName,
  crest,
  tag,
  title,
  subtitle,
  stats,
  footer,
  className = "",
}: {
  palette: TeamPalette;
  clubName: string;
  crest?: string | null;
  /** "♥ Clube do coração", "👑 Embaixador do Tigrão"… */
  tag: ReactNode;
  /** texto grande (normalmente o nome do time) */
  title: ReactNode;
  subtitle?: ReactNode;
  stats?: BannerStat[];
  /** nome e cidade do torcedor etc. */
  footer?: ReactNode;
  className?: string;
}) {
  const fg = palette.onPrimary;
  return (
    <section
      className={`relative min-h-[230px] w-full overflow-hidden rounded-[28px] p-5 ${className}`}
      style={{ backgroundColor: palette.primary, color: fg }}
      data-testid="team-hero-banner"
    >
      {/* 3 listras diagonais, atrás do texto */}
      <TeamStripes palette={palette} testId="team-hero-stripes" />

      <div className="relative z-10 flex items-center gap-4">
        <span className="flex h-[88px] w-[88px] shrink-0 items-center justify-center rounded-full bg-white shadow-xl">
          <ClubLogo src={crest ?? undefined} alt={clubName} clubName={clubName} size="lg" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-extrabold uppercase tracking-[0.16em] opacity-90">{tag}</p>
          <h1 className="text-[34px] font-black not-italic uppercase leading-[0.95] tracking-tighter break-words" data-testid="team-hero-title">
            {title}
          </h1>
          {subtitle && <p className="mt-1 text-sm opacity-85">{subtitle}</p>}
        </div>
      </div>

      {stats && stats.length > 0 && (
        <div className="relative z-10 mt-4 flex flex-wrap gap-2">
          {stats.map((s) => (
            <div key={s.label} className="rounded-2xl px-3 py-1.5" style={{ backgroundColor: "rgba(0,0,0,0.22)" }} data-testid="team-hero-stat">
              <p className="text-lg font-black leading-tight">{s.value}</p>
              <p className="text-[10px] font-bold uppercase opacity-85">{s.label}</p>
            </div>
          ))}
        </div>
      )}

      {footer && <div className="relative z-10 mt-4 border-t pt-3" style={{ borderColor: "rgba(255,255,255,0.25)" }}>{footer}</div>}
    </section>
  );
}
