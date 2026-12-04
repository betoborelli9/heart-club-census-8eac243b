/**
 * [CAMINHO]: src/components/inicio/InicioTopBar.tsx
 * [MÓDULO]: Topo do Início no CELULAR (mockup aprovado, tela 04): logo do Heart Club (o ORIGINAL) à esquerda; idioma, lupa, sino e
 * avatar à direita. A lupa abre a busca de clube em tela cheia (ClubSearchSheet); escolher um clube abre a Página do clube (bug #11).
 * No computador estes itens ficam no cabeçalho (AppHeader).
 */
import { useState } from "react";
import { Link } from "react-router-dom";
import { Search } from "lucide-react";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { AvatarMenu } from "@/components/hc/AvatarMenu";
import { ClubSearchSheet, roundBtn } from "@/components/hc/ClubSearchSheet";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import logo from "@/assets/logo-384.png";

export function InicioTopBar() {
  const { t } = useTranslationApp();
  const { user } = useUser();
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="flex items-center justify-between gap-2 lg:hidden" data-testid="inicio-topbar">
        <Link to="/dashboard" aria-label="Heart Club" className="flex-none">
          <img src={logo} alt="Heart Club" className="h-11 w-11 object-contain mix-blend-screen" />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher variant="pill" />
          <button type="button" className={roundBtn} aria-label={t("inicio.search_club")} onClick={() => setOpen(true)} data-testid="inicio-search-open">
            <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          </button>
          <NotificationBell userId={user?.id} variant="round" />
          <AvatarMenu />
        </div>
      </div>
      <ClubSearchSheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}
