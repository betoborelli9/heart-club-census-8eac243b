/**
 * [CAMINHO]: src/components/inicio/InicioTopBar.tsx
 * [MÓDULO]: Topo do Início no CELULAR (mockup aprovado, tela 04): logo do Heart Club (o ORIGINAL) à esquerda; idioma, lupa, sino e
 * avatar à direita. A lupa abre a busca de clube em tela cheia; escolher um clube abre a Página do clube (bug #11).
 * No computador estes itens ficam no cabeçalho (AppHeader).
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Loader2, Search, X } from "lucide-react";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { AvatarMenu } from "@/components/hc/AvatarMenu";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { useOpenClub } from "@/hooks/useOpenClub";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import logo from "@/assets/logo-384.png";

export function InicioTopBar() {
  const { t } = useTranslationApp();
  const { user } = useUser();
  const [open, setOpen] = useState(false);
  const search = useClubSearch();
  const { openClub, busy, msg } = useOpenClub();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 50);
    else search.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const round = "hc-press grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 text-hc-text";
  return (
    <>
      <div className="flex items-center justify-between gap-2 lg:hidden" data-testid="inicio-topbar">
        <Link to="/dashboard" aria-label="Heart Club" className="flex-none">
          <img src={logo} alt="Heart Club" className="h-11 w-11 object-contain mix-blend-screen" />
        </Link>
        <div className="flex items-center gap-2">
          <LanguageSwitcher variant="pill" />
          <button type="button" className={round} aria-label={t("inicio.search_club")} onClick={() => setOpen(true)} data-testid="inicio-search-open">
            <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          </button>
          <NotificationBell userId={user?.id} variant="round" />
          <AvatarMenu />
        </div>
      </div>

      {open && (
        <div className="fixed inset-0 z-[60] bg-hc-bg px-5 pt-5 lg:hidden" role="dialog" aria-modal="true" aria-label={t("inicio.search_club")} data-testid="inicio-search-sheet">
          <div className="flex items-center gap-2">
            <label className="flex h-[52px] flex-1 items-center gap-3 rounded-full border border-white/[.08] bg-hc-surface px-4 text-hc-muted">
              {busy ? <Loader2 className="h-5 w-5 flex-none animate-spin" /> : <Search className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />}
              <input
                ref={input}
                value={search.query}
                onChange={(e) => search.setQuery(e.target.value)}
                onFocus={() => search.setOpen(true)}
                placeholder={t("inicio.search_club")}
                aria-label={t("inicio.search_club")}
                className="min-w-0 flex-1 bg-transparent text-base text-hc-text outline-none placeholder:text-hc-muted"
              />
            </label>
            <button type="button" className={round} aria-label={t("inicio.close")} onClick={() => setOpen(false)}>
              <X className="h-5 w-5" aria-hidden />
            </button>
          </div>
          <ResultsList
            results={search.results}
            loading={search.loading}
            open={search.query.trim().length >= 3}
            onPick={(c) => openClub({ name: c.name, api_id: c.api_id }).then((ok) => ok && setOpen(false))}
          />
          {msg && <p className="mt-3 text-sm text-hc-muted" role="status">{msg}</p>}
        </div>
      )}
    </>
  );
}
