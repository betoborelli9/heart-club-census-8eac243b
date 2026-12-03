/**
 * 📁 src/components/AppNavBar.tsx
 * 🧭 Menu de baixo (visual novo): cápsula flutuante e fixa com 5 itens — Início, Jogos, Ranking, Mapa, Embaixador.
 * O item da página aberta vira uma pílula laranja com o nome; os outros mostram ícone e nome pequeno.
 * "Embaixadores" e "Painel do embaixador" viraram uma página só (/embaixador). O atalho do Admin continua só para o Master.
 */

import { NavLink, useLocation } from "react-router-dom";
import { Home, Trophy, MapPin, Megaphone, LayoutDashboard, CalendarDays } from "lucide-react";
import { cn } from "@/lib/utils";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import { isMasterEmail } from "@/lib/master";

// rotas que também contam como o item (ex.: /clube/:id pertence a "Início"; /ranking e /estatisticas são o Ranking)
const MATCH: Record<string, (p: string) => boolean> = {
  "/dashboard": (p) => p === "/dashboard" || p === "/noticias" || p.startsWith("/clube/"),
  "/jogos": (p) => p === "/jogos",
  "/stats": (p) => p === "/stats" || p === "/ranking" || p === "/estatisticas",
  "/mapa-calor": (p) => p === "/mapa-calor",
  "/embaixador": (p) => p === "/embaixador" || p === "/embaixadores" || p === "/painel-embaixador",
};

export default function AppNavBar() {
  const { t } = useTranslationApp();
  const { user } = useUser();
  const { pathname } = useLocation();
  const isMasterAdmin = isMasterEmail(user?.email);
  const ITEMS = [
    { to: "/dashboard", label: t("navbar.home"), icon: Home },
    { to: "/jogos", label: t("navbar.games"), icon: CalendarDays },
    { to: "/stats", label: t("navbar.ranking"), icon: Trophy },
    { to: "/mapa-calor", label: t("navbar.map"), icon: MapPin },
    { to: "/embaixador", label: t("navbar.ambassadors"), icon: Megaphone },
    // Atalho pro painel admin, visível só pro master admin (betoborelli9)
    ...(isMasterAdmin ? [{ to: "/admin", label: t("navbar.admin"), icon: LayoutDashboard }] : []),
  ];

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 px-3"
      style={{ paddingBottom: "max(12px, env(safe-area-inset-bottom))" }}
      aria-label={t("navbar.aria")}
    >
      <ul
        className="mx-auto flex max-w-xl items-center justify-around gap-0.5 rounded-[28px] border border-white/10 bg-[#141414]/95 p-1.5 shadow-2xl backdrop-blur"
        data-testid="app-navbar"
      >
        {ITEMS.map(({ to, label, icon: Icon }) => {
          const active = (MATCH[to] ?? ((p: string) => p === to))(pathname);
          return (
            <li key={to} className={cn("min-w-0", active ? "shrink-0" : "flex-1")}>
              <NavLink
                to={to}
                end
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : "false"}
                className={cn(
                  "flex items-center justify-center rounded-[22px] transition",
                  active
                    ? "min-h-[48px] gap-2 bg-[#FF5500] px-4 text-[15px] font-extrabold text-white shadow-[0_0_18px_rgba(255,85,0,0.35)]"
                    : "min-h-[48px] flex-col gap-0.5 px-0.5 text-[11px] font-semibold text-white/70 hover:text-white",
                )}
              >
                <Icon className={active ? "h-5 w-5 shrink-0" : "h-5 w-5 shrink-0 text-white/75"} />
                <span className={cn("truncate", active ? "" : "w-full text-center")}>{label}</span>
              </NavLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
