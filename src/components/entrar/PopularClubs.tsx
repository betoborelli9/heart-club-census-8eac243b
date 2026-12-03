/**
 * [CAMINHO]: src/components/entrar/PopularClubs.tsx
 * [MÓDULO]: "Mais votados no censo" da porta de entrada (/entrar): grade 3 × 3 (9 escudos) do design novo, para tocar sem digitar.
 * Os clubes vêm do censo (função entrada_mais_votados: só os NOMES, nenhum número de votos); se ela não responder, entra uma
 * lista fixa. Os escudos e as cores vêm do cadastro público de clubes. Tocar no escudo só MARCA o time (quem abre o Google é o botão).
 * Se o cadastro não responder, a faixa simplesmente não aparece (a busca continua funcionando).
 */
import { useEffect, useState } from "react";
import { Check } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { mapCacheRow, type ClubSearchResult } from "@/lib/search-clubs";
import { clubDisplayName } from "@/lib/display-names";

/** nome como está no cadastro de clubes → nome escrito no botão (lista fixa de reserva: 9 clubes) */
export const POPULAR_CLUBS: { nome: string; label: string }[] = [
  { nome: "Vila Nova", label: "Vila Nova" },
  { nome: "Rio Verde", label: "Rio Verde" },
  { nome: "Flamengo", label: "Flamengo" },
  { nome: "Atletico Goianiense", label: "Atlético-GO" },
  { nome: "Goias", label: "Goiás" },
  { nome: "Palmeiras", label: "Palmeiras" },
  { nome: "Sao Paulo", label: "São Paulo" },
  { nome: "Vasco DA Gama", label: "Vasco" },
  { nome: "Corinthians", label: "Corinthians" },
];
/** grade 3 × 3 do design novo (tela 01) */
export const POPULAR_LIMIT = 9;
const LABELS = new Map(POPULAR_CLUBS.map((p) => [p.nome, p.label]));

async function topNames(): Promise<string[]> {
  try {
    const { data, error } = await (supabase as any).rpc("entrada_mais_votados", { p_limit: POPULAR_LIMIT });
    if (!error && Array.isArray(data)) {
      const names = data.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0).slice(0, POPULAR_LIMIT);
      if (names.length >= 3) return names;
    }
  } catch {
    /* usa a lista fixa */
  }
  return POPULAR_CLUBS.slice(0, POPULAR_LIMIT).map((p) => p.nome);
}

export function PopularClubs({
  onPick,
  selectedId,
  onLoaded,
}: {
  onPick: (club: ClubSearchResult) => void;
  selectedId?: string | null;
  /** avisa quais clubes estão na grade (a Entrada só mostra a linha "escolhido" para clube que veio da busca) */
  onLoaded?: (ids: string[]) => void;
}) {
  const { t } = useTranslationApp();
  const [items, setItems] = useState<{ club: ClubSearchResult; label: string }[]>([]);

  useEffect(() => {
    let off = false;
    (async () => {
      try {
        const names = await topNames();
        const { data, error } = await supabase.from("clubes_cache").select("*").in("nome", names);
        if (error || !Array.isArray(data)) return;
        const list: { club: ClubSearchResult; label: string }[] = [];
        for (const nome of names) {
          // se houver mais de uma linha com o mesmo nome, vale a que tem o código oficial da API de futebol
          const rows = data.filter((r: any) => r?.nome === nome);
          const row = rows.find((r: any) => r.api_id) ?? rows[0];
          if (row) list.push({ club: mapCacheRow(row), label: LABELS.get(nome) ?? clubDisplayName(row.nome_curto && String(row.nome_curto).length > 3 ? String(row.nome_curto) : nome) });
        }
        if (!off) {
          setItems(list);
          onLoaded?.(list.map((i) => i.club.id));
        }
      } catch {
        /* sem a faixa: a busca continua */
      }
    })();
    return () => {
      off = true;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  if (items.length === 0) return null;
  return (
    <div data-testid="entrar-popular">
      <p className="mb-2.5 mt-4 text-[13px] font-semibold uppercase tracking-[.04em] text-hc-muted lg:mb-3 lg:mt-[22px]">{t("entrar.popular_title")}</p>
      <div className="grid grid-cols-3 gap-2 lg:gap-3">
        {items.map(({ club, label }) => {
          const selected = !!selectedId && selectedId === club.id;
          return (
            <button
              key={club.id}
              type="button"
              onClick={() => onPick(club)}
              data-testid="entrar-popular-club"
              aria-pressed={selected}
              className={`hc-press relative flex min-w-0 flex-col items-center rounded-[22px] px-2 py-3 text-center lg:py-5 ${
                selected ? "border-2 border-hc-orange bg-hc-surface-2" : "border border-white/[.07] bg-hc-surface"
              }`}
            >
              <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-white/[.06] p-1.5 lg:h-14 lg:w-14 lg:p-[7px]">
                <ClubLogo src={club.logo} alt={t("entrar.crest_alt", { club: label })} clubName={club.name} size="md" className="h-full w-full sm:h-full sm:w-full" />
              </span>
              <span className={`mt-2 w-full truncate text-sm ${selected ? "font-bold text-hc-text" : "font-semibold text-[#E4E4E7]"}`}>{label}</span>
              {selected && (
                <span className="absolute right-2 top-2 grid h-6 w-6 place-items-center rounded-full bg-hc-orange text-hc-bg" data-testid="entrar-popular-check">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} />
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
