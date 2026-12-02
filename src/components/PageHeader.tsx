/**
 * [CAMINHO]: src/components/PageHeader.tsx
 * [MÓDULO]: Cabeçalho do visual novo, igual em todas as páginas: faixa fina com as cores do time + barra preta com o logo,
 * o idioma (PT), a busca (opcional) e as notificações.
 */
import type { ReactNode } from "react";
import { TeamStrip } from "@/components/TeamHeroBanner";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import type { TeamPalette } from "@/lib/team-palette";
import logoImg from "@/assets/logo-384.png";

export function PageHeader({ palette, userId, children }: { palette: TeamPalette; userId?: string | null; children?: ReactNode }) {
  const { language } = useTranslationApp() as any;
  return (
    <>
      <TeamStrip palette={palette} />
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/95 px-4 py-2 backdrop-blur" data-testid="page-header">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <img src={logoImg} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" />
          <div className="relative flex items-center gap-1.5">
            <span className="flex items-center rounded-full border border-white/10 bg-white/5 pl-3 text-xs font-bold text-white/80">
              {(language || "pt").toUpperCase()}
              <LanguageSwitcher />
            </span>
            {children}
            <NotificationBell userId={userId ?? undefined} />
          </div>
        </div>
      </header>
    </>
  );
}
