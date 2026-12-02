/**
 * [CAMINHO]: src/components/entrar/PopularClubs.tsx
 * [MÓDULO]: "🔥 Mais votados até agora" da porta de entrada (/entrar): 6 escudos para tocar, sem digitar.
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
import { entryAccent } from "@/lib/entry-accent";

/** nome como está no cadastro de clubes → nome escrito no botão (lista fixa de reserva: 9 clubes, entram os 6 primeiros) */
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
const LABELS = new Map(POPULAR_CLUBS.map((p) => [p.nome, p.label]));

async function topNames(): Promise<string[]> {
  try {
    const { data, error } = await (supabase as any).rpc("entrada_mais_votados", { p_limit: 6 });
    if (!error && Array.isArray(data)) {
      const names = data.filter((s: unknown): s is string => typeof s === "string" && s.trim().length > 0).slice(0, 6);
      if (names.length >= 3) return names;
    }
  } catch {
    /* usa a lista fixa */
  }
  return POPULAR_CLUBS.slice(0, 6).map((p) => p.nome);
}

export function PopularClubs({ onPick, selectedId }: { onPick: (club: ClubSearchResult) => void; selectedId?: string | null }) {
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
          if (row) list.push({ club: mapCacheRow(row), label: LABELS.get(nome) ?? (row.nome_curto && String(row.nome_curto).length > 3 ? String(row.nome_curto) : nome) });
        }
        if (!off) setItems(list);
      } catch {
        /* sem a faixa: a busca continua */
      }
    })();
    return () => {
      off = true;
    };
  }, []);

  if (items.length === 0) return null;
  return (
    <div className="space-y-2" data-testid="entrar-popular">
      <p className="text-xs font-bold uppercase tracking-wider text-white/55">{t("entrar.popular_title")}</p>
      <div className="grid grid-cols-3 gap-2">
        {items.map(({ club, label }) => {
          const selected = !!selectedId && selectedId === club.id;
          const accent = entryAccent(club).main;
          return (
            <button
              key={club.id}
              type="button"
              onClick={() => onPick(club)}
              data-testid="entrar-popular-club"
              aria-pressed={selected}
              style={selected ? { borderColor: accent, backgroundColor: `${accent}26`, boxShadow: `0 0 0 1px ${accent}` } : undefined}
              className="relative flex min-w-0 flex-col items-center gap-1.5 rounded-2xl border border-white/10 bg-card px-1 py-3 transition active:scale-95"
            >
              {selected && (
                <span className="absolute right-1.5 top-1.5 flex h-5 w-5 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }} data-testid="entrar-popular-check">
                  <Check className="h-3 w-3" strokeWidth={4} />
                </span>
              )}
              <ClubLogo src={club.logo} alt={club.name} size="md" />
              <span className="w-full truncate px-1 text-center text-[12px] font-bold">{label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
