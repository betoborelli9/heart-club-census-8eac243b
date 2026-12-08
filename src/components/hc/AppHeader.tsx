/**
 * [CAMINHO]: src/components/hc/AppHeader.tsx
 * [MÓDULO]: Cabeçalho do COMPUTADOR, igual em todas as telas (design novo, mockup aprovado — DESIGN-SYSTEM seção 4):
 * logo (o ORIGINAL do Heart Club) · Início, Jogos, Ranking, Mapa de calor, Embaixador (ativo em laranja) · busca de clube
 * (abre a Página do clube) · idioma · sino · avatar. No celular não aparece (lá a navegação é a barra de baixo).
 */
import { useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { Loader2, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import { useUser } from "@/contexts/UserContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { NAV_MATCH, useNavItems } from "@/components/AppNavBar";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { AvatarMenu } from "@/components/hc/AvatarMenu";
import { clubPagePath } from "@/lib/open-club";
import type { ClubSearchResult } from "@/lib/search-clubs";
import logo from "@/assets/logo-384.png";

export function AppHeader() {
  const { t } = useTranslationApp();
  const { pathname } = useLocation();
  const navInd = useSlidingIndicator<HTMLElement>(pathname);
  const navigate = useNavigate();
  const { user, isAuthenticated } = useUser();
  const items = useNavItems();
  const search = useClubSearch();
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  // Escolher um clube na busca abre a Página do clube dele (bug #11)
  const openClub = async (c: ClubSearchResult) => {
    search.reset();
    setBusy(true);
    setMsg(null);
    try {
      const path = await clubPagePath({ name: c.name, api_id: c.api_id });
      if (path) navigate(path);
      else setMsg(t("hc_shell.search_none"));
    } catch {
      setMsg(t("hc_shell.search_none"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <header className="hidden border-b border-white/[.07] bg-hc-bg lg:block" data-testid="app-header">
      <div className="mx-auto flex max-w-container items-center gap-3.5 px-8 py-4">
        <Link to="/dashboard" className="flex flex-none items-center" aria-label="Heart Club">
          <img src={logo} alt="Heart Club" className="h-11 w-11 object-contain mix-blend-screen" />
        </Link>
        <nav ref={navInd.ref as any} className="relative flex flex-wrap gap-1" aria-label={t("navbar.aria")}>
          {/* fundo laranja que desliza até o link ativo */}
          <span aria-hidden className={cn("hc-slide-ind hc-glass rounded-full bg-hc-orange", navInd.ready && "hc-slide-ind-anim")} style={navInd.style} />
          {items.map(({ to, long }) => {
            const active = (NAV_MATCH[to] ?? ((p: string) => p === to))(pathname);
            return (
              <Link
                key={to}
                to={to}
                aria-current={active ? "page" : undefined}
                data-active={active ? "true" : "false"}
                className={cn(
                  "relative z-10 rounded-full px-[13px] py-2.5 text-[15px] font-semibold transition-colors duration-hc-base",
                  active ? "text-hc-on-orange" : "text-hc-text-2 hover:bg-hc-surface-2 hover:text-white",
                  active && !navInd.measured && "bg-hc-orange",
                )}
              >
                {long}
              </Link>
            );
          })}
        </nav>
        <div className="flex-1" />
        <div className="relative">
          <label className="flex h-11 w-[180px] items-center gap-2.5 rounded-full border border-white/[.08] bg-hc-surface px-4 text-hc-muted focus-within:w-[240px]">
            {busy ? <Loader2 className="h-[18px] w-[18px] flex-none animate-spin" /> : <Search className="h-[18px] w-[18px] flex-none" strokeWidth={1.8} aria-hidden />}
            <input
              value={search.query}
              onChange={(e) => {
                setMsg(null);
                search.setQuery(e.target.value);
              }}
              onFocus={() => search.setOpen(true)}
              onBlur={() => setTimeout(() => search.setOpen(false), 200)}
              placeholder={t("hc_shell.search_club")}
              aria-label={t("hc_shell.search_club")}
              className="min-w-0 flex-1 bg-transparent text-sm text-hc-text outline-none placeholder:text-hc-muted"
              data-testid="header-search"
            />
          </label>
          <div className="absolute right-0 top-full z-50 w-[340px]">
            <ResultsList results={search.results} loading={search.loading} open={search.open && search.query.trim().length >= 3} onPick={openClub} />
            {msg && <p className="mt-2 rounded-field border border-white/[.07] bg-hc-surface p-3 text-sm text-hc-muted" role="status">{msg}</p>}
          </div>
        </div>
        <LanguageSwitcher variant="pill" />
        {isAuthenticated && <NotificationBell userId={user?.id} variant="round" />}
        {isAuthenticated && <AvatarMenu />}
      </div>
    </header>
  );
}
