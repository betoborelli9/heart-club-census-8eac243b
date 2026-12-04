/**
 * [CAMINHO]: src/components/ClubSelectorRow.tsx
 * [MÓDULO]: Seletor de times da página Notícias (visual novo, igual aos botões de Jogos): o time do coração primeiro (com o
 * coraçãozinho) + até 4 simpatias, cada um com escudo e nome. Tocou, a página passa a mostrar aquele time e assume a cor dele.
 * Os escudos e os ids vêm do cadastro de clubes (clubes_cache); sem escudo, aparece a inicial pelo componente ClubLogo.
 */
import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { cn } from "@/lib/utils";
import { clubDisplayName } from "@/lib/display-names";
import { ClubLogo } from "@/components/ClubLogo";

type Row = { nome: string; escudo_url: string | null; api_id: string | number | null };

export function ClubSelectorRow({
  heartName,
  sympathies,
  selected,
  accent,
  onSelect,
}: {
  heartName?: string | null;
  sympathies: string[];
  selected?: string | null;
  accent: string;
  onSelect: (name: string, apiId: number | null) => void;
}) {
  const [rows, setRows] = useState<Record<string, Row>>({});
  const names = useMemo(() => [heartName, ...sympathies].filter((n): n is string => !!n), [heartName, sympathies]);
  const key = names.join("|");

  useEffect(() => {
    if (!names.length) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await (supabase as any).from("clubes_cache").select("nome, escudo_url, api_id").in("nome", names);
        if (off || !Array.isArray(data)) return;
        const m: Record<string, Row> = {};
        for (const r of data as Row[]) if (!m[r.nome] || (!m[r.nome].api_id && r.api_id)) m[r.nome] = r;
        setRows(m);
      } catch {
        /* escudos aparecem pelo nome */
      }
    })();
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!names.length) return null;
  const sel = (selected || heartName || "").toLowerCase();

  return (
    <div className="no-scrollbar -mx-5 flex gap-2.5 overflow-x-auto px-5 lg:mx-0 lg:flex-wrap lg:px-0" role="tablist" data-testid="club-selector">
      {names.map((n, i) => {
        const isHeart = i === 0;
        const active = n.toLowerCase() === sel;
        return (
          <button
            key={n}
            type="button"
            role="tab"
            onClick={() => onSelect(n, rows[n]?.api_id ? Number(rows[n].api_id) : null)}
            aria-selected={active}
            aria-pressed={active}
            title={n}
            data-testid={isHeart ? "sel-heart" : "sel-sympathy"}
            className={cn(
              "hc-press flex h-[52px] flex-none items-center gap-2.5 rounded-full border pl-1.5 pr-4 text-[16px] font-semibold transition-colors duration-hc-base lg:h-[60px] lg:pl-2 lg:pr-5 lg:text-[17px]",
              active ? "border-white bg-white text-[#0B0B0C]" : "border-white/[.08] bg-hc-surface text-hc-text hover:border-white/[.16]",
            )}
          >
            <span className={cn("grid h-10 w-10 flex-none place-items-center rounded-full lg:h-11 lg:w-11", active ? "bg-[#F1F1F2]" : "bg-hc-surface-3")}>
              <ClubLogo src={rows[n]?.escudo_url ?? undefined} alt={n} clubName={n} className="!h-[72%] !w-[72%] object-contain" />
            </span>
            <span className="whitespace-nowrap">{clubDisplayName(n)}</span>
            {isHeart && <Heart className="h-4 w-4 flex-none fill-current" style={{ color: active ? accent : undefined }} aria-label="coração" />}
          </button>
        );
      })}
    </div>
  );
}
