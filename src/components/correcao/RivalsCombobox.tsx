/**
 * [CAMINHO]: src/components/correcao/RivalsCombobox.tsx
 * [MÓDULO]: Autocomplete multi-select de rivais (busca em clubes_cache).
 *  - Sugere clubes existentes no banco para garantir nome canônico + escudo.
 *  - Exibe rivais selecionados como chips com escudo e X (mockup tela 10); "+ Adicionar rival" abre a busca.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Search, Loader2, X, Plus } from "lucide-react";
import { clubDisplayName } from "@/lib/display-names";
import { ClubLogo } from "@/components/ClubLogo";
import { searchClubsWithFallback, persistClubsIfMissing, type ClubSearchResult } from "@/lib/search-clubs";
import { useTranslationApp } from "@/hooks/useTranslationApp";

interface ClubRow {
  id: string;
  nome: string;
  cidade: string | null;
  pais: string | null;
  escudo_url: string | null;
  source: "local" | "api";
}

interface Props {
  value: string[];
  onChange: (rivals: string[]) => void;
  excludeName?: string;
  placeholder?: string;
  /** texto do botão "+ Adicionar rival" */
  addLabel?: string;
}

const norm = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();

/** Sem limite prático: serve só de trava contra preenchimento abusivo (o servidor usa o mesmo número). */
const MAX_RIVALS = 20;

export default function RivalsCombobox({ value, onChange, excludeName, placeholder, addLabel = "Adicionar rival" }: Props) {
  const { t } = useTranslationApp();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<ClubRow[]>([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => {
    const onDoc = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (query.trim().length < 3) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    debounceRef.current = setTimeout(async () => {
      const q = query.trim();
      // Hybrid search: clubes_cache FIRST + API-Football fallback (same as Voting page)
      const found: ClubSearchResult[] = await searchClubsWithFallback(q, 15);
      const exNorm = excludeName ? norm(excludeName) : "";
      const valSet = new Set(value.map(norm));
      const rows: ClubRow[] = found
        .filter((r) => norm(r.name) !== exNorm && !valSet.has(norm(r.name)))
        .map((r) => ({
          id: r.id,
          nome: r.name,
          cidade: r.city || null,
          pais: r.country || null,
          escudo_url: r.logo || null,
          source: r.source,
        }));
      setResults(rows);
      setLoading(false);
    }, 250);
  }, [query, value, excludeName]);

  const addByName = (name: string, club?: ClubRow) => {
    const clean = name.trim();
    if (!clean) return;
    if (value.some((v) => norm(v) === norm(clean))) return;
    if (value.length >= MAX_RIVALS) return;
    onChange([...value, club?.nome || clean]);
    setQuery("");
    setResults([]);
    setAdding(false);
    // Se veio da API-Football, persiste no clubes_cache em background
    // para que o escudo apareça na coluna de Rivais do Dashboard.
    if (club?.source === "api") {
      persistClubsIfMissing([
        {
          id: club.id,
          name: club.nome,
          shortName: club.nome,
          location: [club.cidade, club.pais].filter(Boolean).join(", "),
          logo: club.escudo_url || "",
          city: club.cidade || "",
          state: "",
          country: club.pais || "",
          source: "api",
          api_id: Number(String(club.id).replace(/^api-/, "")) || null,
        },
      ]).catch(() => {});
    }
  };

  const remove = (name: string) => onChange(value.filter((v) => v !== name));

  const canAddFreeText = useMemo(() => {
    const q = query.trim();
    if (q.length < 2) return false;
    if (value.some((v) => norm(v) === norm(q))) return false;
    if (results.some((r) => norm(r.nome) === norm(q))) return false;
    return true;
  }, [query, value, results]);

  const full = value.length >= MAX_RIVALS;

  return (
    <div className="relative" ref={wrapRef}>
      {/* CHIPS (escudo + nome + X) e "Adicionar rival" */}
      <div className="flex flex-wrap gap-2" data-testid="rival-chips">
        {value.map((rival) => (
          <span key={rival} className="inline-flex h-12 items-center gap-2.5 rounded-full border border-white/[.08] bg-hc-surface-2 pl-1.5 pr-2" data-testid="rival-chip">
            <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white">
              <ClubLogo src={undefined} alt={rival} clubName={rival} size="xs" className="!h-[72%] !w-[72%] object-contain" />
            </span>
            <span className="text-[15px] font-semibold">{clubDisplayName(rival)}</span>
            <button
              type="button"
              onClick={() => remove(rival)}
              className="hc-press-icon grid h-8 w-8 place-items-center rounded-full text-hc-text-2 hover:bg-white/10"
              aria-label={t("components.rivals_combobox.remove_aria", { name: rival })}
            >
              <X className="h-4 w-4" aria-hidden />
            </button>
          </span>
        ))}
        {!full && !adding && (
          <button
            type="button"
            onClick={() => {
              setAdding(true);
              setOpen(true);
            }}
            className="hc-press inline-flex h-12 items-center gap-2 rounded-full border border-dashed border-hc-dashed px-5 text-[15px] font-semibold text-hc-text hover:border-hc-faint"
            data-testid="add-rival"
          >
            <Plus className="h-[18px] w-[18px]" aria-hidden /> {addLabel}
          </button>
        )}
      </div>

      {/* BUSCA (abre ao tocar em "Adicionar rival") */}
      {adding && !full && (
        <div className="relative mt-3">
          <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-hc-muted" aria-hidden />
          <input
            autoFocus
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                setAdding(false);
                setQuery("");
              }
              if (e.key === "Enter" && canAddFreeText) {
                e.preventDefault();
                addByName(query);
              }
            }}
            placeholder={placeholder || t("components.rivals_combobox.placeholder")}
            className="h-[52px] w-full rounded-field border border-white/[.12] bg-hc-bg pl-11 pr-11 text-[16px] outline-none placeholder:text-hc-off focus:border-hc-orange"
            data-testid="rival-search"
          />
          {loading && <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-hc-orange" aria-hidden />}

          {open && (results.length > 0 || canAddFreeText) && (
            <div className="absolute left-0 right-0 z-50 mt-1.5 max-h-72 overflow-y-auto rounded-card border border-white/[.1] bg-hc-surface-2 shadow-2xl">
              {results.map((club) => (
                <button
                  key={club.id}
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addByName(club.nome, club);
                  }}
                  className="flex w-full items-center gap-3 border-b border-white/[.05] px-3 py-2.5 text-left hover:bg-white/5"
                >
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-white">
                    <ClubLogo src={club.escudo_url || undefined} alt={club.nome} size="xs" className="!h-[72%] !w-[72%] object-contain" />
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate text-[15px] font-semibold">{clubDisplayName(club.nome)}</span>
                    <span className="truncate text-[13px] text-hc-muted">{[club.cidade, club.pais].filter(Boolean).join(" · ")}</span>
                  </span>
                </button>
              ))}
              {canAddFreeText && (
                <button
                  type="button"
                  onMouseDown={(e) => {
                    e.preventDefault();
                    addByName(query);
                  }}
                  className="flex w-full items-center gap-2 px-3 py-3 text-left hover:bg-white/5"
                >
                  <Plus className="h-4 w-4 flex-none text-hc-orange" aria-hidden />
                  <span className="text-[14px] text-hc-text-2">
                    {t("components.rivals_combobox.add_manual_prefix")} <span className="font-bold text-hc-orange-text">"{query.trim()}"</span>{" "}
                    {t("components.rivals_combobox.add_manual_suffix")}
                  </span>
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
