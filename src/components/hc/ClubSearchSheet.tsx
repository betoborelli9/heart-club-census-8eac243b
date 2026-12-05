/**
 * [CAMINHO]: src/components/hc/ClubSearchSheet.tsx
 * [MÓDULO]: Busca de clube em tela cheia do CELULAR (lupa do Início e da tela Jogos). Escolher um clube abre a Página
 * do clube dele (bug #11). No computador a busca fica no cabeçalho (AppHeader).
 */
import { useEffect, useRef } from "react";
import { Loader2, Search, X } from "lucide-react";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { useOpenClub } from "@/hooks/useOpenClub";
import { useTranslationApp } from "@/hooks/useTranslationApp";

export const roundBtn = "hc-press grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 text-hc-text";

/** tab: aba da Página do clube que abre (a Página do clube mantém a aba em que o torcedor estava).
 *  onPick: em vez de abrir a Página do clube, a tela decide o que fazer (o Ranking passa a mostrar o clube escolhido). */
export function ClubSearchSheet({
  open,
  onClose,
  tab = "jogos",
  onPick,
}: {
  open: boolean;
  onClose: () => void;
  tab?: string;
  onPick?: (c: { name: string; api_id?: number | null }) => void;
}) {
  const { t } = useTranslationApp();
  const search = useClubSearch();
  const { openClub, busy, msg } = useOpenClub();
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) setTimeout(() => input.current?.focus(), 50);
    else search.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;
  return (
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
        <button type="button" className={roundBtn} aria-label={t("inicio.close")} onClick={onClose}>
          <X className="h-5 w-5" aria-hidden />
        </button>
      </div>
      {/* a lista é "absolute top-full": precisa de um pai relativo logo abaixo do campo (senão cai depois do fim da tela) */}
      <div className="relative" data-testid="search-results-anchor">
        <ResultsList
          results={search.results}
          loading={search.loading}
          open={search.query.trim().length >= 3}
          onPick={(c) => (onPick ? onPick({ name: c.name, api_id: c.api_id }) : openClub({ name: c.name, api_id: c.api_id }, tab).then((ok) => ok && onClose()))}
        />
      </div>
      {msg && <p className="mt-3 text-sm text-hc-muted" role="status">{msg}</p>}
    </div>
  );
}
