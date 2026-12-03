/**
 * 📁 src/components/AppNavBar.tsx
 * 🧭 Barra de baixo do CELULAR (design novo, mockup aprovado — DESIGN-SYSTEM seção 4):
 * cápsula flutuante (16 px das bordas, 20 px do fim, 72 px de altura, fundo rgba(28,28,31,.92), raio 999, sombra --shadow-nav).
 * 5 itens: Início, Jogos, Ranking, Mapa, Embaixador. Item ativo = pílula laranja de 56 px com ícone + nome (texto preto);
 * os outros só o ícone (24 px, traço 1.8) com nome acessível. Atrás da barra, um degradê de 130 px que não recebe clique.
 * No computador a navegação fica no cabeçalho (AppHeader). O atalho do Admin continua só para o Master.
 */

import { Link, useLocation } from "react-router-dom";
import { Home, Trophy, Map, Megaphone, LayoutDashboard, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import { isMasterEmail } from "@/lib/master";

// rotas que também contam como o item (ex.: /clube/:id pertence a "Início"; /ranking e /estatisticas são o Ranking)
export const NAV_MATCH: Record<string, (p: string) => boolean> = {
  "/dashboard": (p) => p === "/dashboard" || p === "/noticias",
  "/jogos": (p) => p === "/jogos" || p.startsWith("/clube/"), // mockup: a Página do clube fica dentro de Jogos
  "/stats": (p) => p === "/stats" || p === "/ranking" || p === "/estatisticas",
  "/mapa-calor": (p) => p === "/mapa-calor",
  "/embaixador": (p) => p === "/embaixador" || p === "/embaixadores" || p === "/painel-embaixador",
  "/admin": (p) => p.startsWith("/admin"),
};

export function useNavItems() {
  const { t } = useTranslationApp();
  const { user } = useUser();
  const isMasterAdmin = isMasterEmail(user?.email);
  return [
    { to: "/dashboard", label: t("navbar.home"), long: t("navbar.home"), icon: Home },
    { to: "/jogos", label: t("navbar.games"), long: t("navbar.games"), icon: CalendarDays },
    { to: "/stats", label: t("navbar.ranking"), long: t("navbar.ranking"), icon: Trophy },
    { to: "/mapa-calor", label: t("navbar.map"), long: t("navbar.map_long"), icon: Map },
    { to: "/embaixador", label: t("navbar.ambassadors"), long: t("navbar.ambassadors"), icon: Megaphone },
    // Atalho pro painel admin, visível só pro master admin (betoborelli9)
    ...(isMasterAdmin ? [{ to: "/admin", label: t("navbar.admin"), long: t("navbar.admin"), icon: LayoutDashboard }] : []),
  ];
}

export default function AppNavBar() {
  const { t } = useTranslationApp();
  const { pathname } = useLocation();
  const items = useNavItems();

  return (
    <div className="lg:hidden">
      {/* degradê atrás da barra: o conteúdo some suave por baixo, sem receber clique */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-x-0 bottom-0 z-30 h-[130px]"
        style={{ background: "linear-gradient(to bottom, transparent, rgba(11,11,12,.7))" }}
      />
      <nav
        className="fixed left-4 right-4 z-40 flex h-[72px] items-center justify-between rounded-full border border-white/[.08] px-2 shadow-nav"
        style={{ bottom: "calc(20px + env(safe-area-inset-bottom))", background: "rgba(28,28,31,.92)", backdropFilter: "blur(12px)" }}
        aria-label={t("navbar.aria")}
        data-testid="app-navbar"
      >
        {items.map(({ to, label, icon: Icon }) => {
          const active = (NAV_MATCH[to] ?? ((p: string) => p === to))(pathname);
          return (
            <Link
              key={to}
              to={to}
              aria-current={active ? "page" : undefined}
              aria-label={active ? undefined : label}
              data-active={active ? "true" : "false"}
              className={cn(
                "hc-press flex items-center justify-center rounded-full",
                active ? "h-14 gap-1.5 bg-hc-orange px-4 text-sm font-bold text-hc-on-orange" : "h-14 w-[52px] text-hc-text-2",
              )}
            >
              <Icon className={active ? "h-[22px] w-[22px]" : "h-6 w-6"} strokeWidth={active ? 2 : 1.8} aria-hidden />
              {active && <span className="whitespace-nowrap">{label}</span>}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
