/**
 * [CAMINHO]: src/components/ClubSelectorRow.tsx
 * [MÓDULO]: Seletor de times do visual novo (Notícias e Jogos): o time do coração em destaque (maior, com borda e brilho na cor dele)
 * + até 4 escudos das simpatias (só o escudo). Tocou, a página passa a mostrar aquele time e assume a cor dele.
 * Os escudos e os ids vêm do cadastro de clubes (clubes_cache); sem escudo, aparece a inicial pelo componente ClubLogo.
 */
import { useEffect, useMemo, useState } from "react";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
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
    <div className="flex items-center gap-3 overflow-x-auto py-2" data-testid="club-selector">
      {names.map((n, i) => {
        const isHeart = i === 0;
        const active = n.toLowerCase() === sel;
        const size = isHeart ? "h-[84px] w-[84px]" : "h-[60px] w-[60px]";
        return (
          <button
            key={n}
            onClick={() => onSelect(n, rows[n]?.api_id ? Number(rows[n].api_id) : null)}
            aria-label={n}
            aria-pressed={active}
            title={n}
            data-testid={isHeart ? "sel-heart" : "sel-sympathy"}
            className={`relative flex shrink-0 items-center justify-center rounded-full bg-white transition active:scale-95 ${size} ${active ? "" : "opacity-70"}`}
            style={active ? { boxShadow: `0 0 0 3px ${accent}, 0 0 22px ${accent}66` } : { boxShadow: "0 0 0 1px rgba(255,255,255,0.15)" }}
          >
            <ClubLogo src={rows[n]?.escudo_url ?? undefined} alt={n} clubName={n} size={isHeart ? "md" : "sm"} />
            {isHeart && (
              <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                <Heart className="h-3.5 w-3.5 fill-current" />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}
