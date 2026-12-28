/**
 * [CAMINHO]: src/components/entrar/ClubSearchBox.tsx
 * [MÓDULO]: Busca de clube com espera (debounce) e lista de resultados — usada na escolha do
 * clube do coração (/entrar) e nas simpatias (/confirmar-voto).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { Loader2 } from "lucide-react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { searchClubsWithFallback, type ClubSearchResult } from "@/lib/search-clubs";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName, countryDisplayName } from "@/lib/display-names";

/** Busca de clubes com espera e descarte de resposta velha. */
export function useClubSearch() {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ClubSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const reqId = useRef(0);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 3) {
      setResults([]);
      setOpen(false);
      setLoading(false);
      return;
    }
    const timer = setTimeout(async () => {
      const id = ++reqId.current;
      setLoading(true);
      try {
        const found = await searchClubsWithFallback(term);
        if (id === reqId.current) {
          setResults(found);
          setOpen(true);
        }
      } catch (err) {
        console.error("[ENTRAR] busca falhou", err);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [query]);

  const reset = useCallback(() => {
    reqId.current++;
    setQuery("");
    setResults([]);
    setOpen(false);
  }, []);

  return { query, setQuery, results, loading, open, setOpen, reset };
}

/** "São Paulo, Brasil": cidade, estado (se diferente da cidade) e país no idioma do site, sem repetir. */
export function resultPlace(c: Pick<ClubSearchResult, "city" | "state" | "country" | "location">): string {
  const parts = [c.city, c.state, c.country ? countryDisplayName(c.country) : ""].map((x) => (x || "").trim()).filter(Boolean);
  const key = (x: string) => x.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ");
  // "São Paulo" e "Sao Paulo" contam como o mesmo nome; a cidade às vezes já vem com o estado ("São Paulo, SP")
  const seen = new Set<string>();
  const uniq = parts
    .flatMap((x) => x.split(",").map((y) => y.trim()).filter(Boolean))
    .filter((x) => (seen.has(key(x)) ? false : (seen.add(key(x)), true)));
  return uniq.length ? uniq.join(", ") : c.location || "";
}

export function ResultsList({
  results,
  loading,
  open,
  onPick,
}: {
  results: ClubSearchResult[];
  loading: boolean;
  open: boolean;
  onPick: (c: ClubSearchResult) => void;
}) {
  const { t } = useTranslationApp();
  if (!open && !loading) return null;
  return (
    <div className="absolute left-0 right-0 top-full z-[100] mt-2 max-h-[340px] overflow-y-auto rounded-card border border-white/[.08] bg-hc-surface-2 p-1.5 shadow-[0_16px_40px_rgba(0,0,0,.5)]" data-testid="search-results">
      {loading && results.length === 0 ? (
        <div className="flex items-center justify-center gap-2 p-5 text-[15px] text-hc-muted">
          <Loader2 className="h-4 w-4 animate-spin" /> {t("entrar.searching")}
        </div>
      ) : results.length === 0 ? (
        <p className="p-5 text-center text-[15px] text-hc-muted">{t("entrar.no_results")}</p>
      ) : (
        results.map((club, i) => (
          <button
            key={`${club.id}-${i}`}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onPick(club);
            }}
            className="hc-press flex w-full items-center gap-3.5 rounded-[18px] px-3 py-2.5 text-left hover:bg-white/[.05] focus-visible:bg-white/[.07] focus-visible:outline-none"
            data-testid="search-result"
          >
            <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white/[.06] p-1.5">
              <ClubLogo src={club.logo} alt={club.name} clubName={club.name} size="md" className="h-full w-full sm:h-full sm:w-full" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[16px] font-semibold text-hc-text">{clubDisplayName(club.name)}</span>
              <span className="block truncate text-[14px] text-hc-muted">{resultPlace(club)}</span>
            </span>
          </button>
        ))
      )}
    </div>
  );
}
