/**
 * [CAMINHO]: src/components/dashboard/MyClubsRow.tsx
 * [MÓDULO]: "Seus clubes" do Painel (visual novo): só os escudos — o time do coração (com ♥) e as simpatias. Tocou no escudo, abre a
 * página do clube (/clube/:id). Sem nome nem número: só escudo.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Heart } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { ClubLogo } from "@/components/ClubLogo";

type Row = { nome: string; escudo_url: string | null; api_id: string | number | null };

export default function MyClubsRow({ heartName, sympathies, accent, onFallbackPick }: { heartName?: string | null; sympathies: string[]; accent: string; onFallbackPick?: (name: string) => void }) {
  const { t } = useTranslationApp();
  const navigate = useNavigate();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const names = [heartName, ...sympathies].filter((n): n is string => !!n);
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

  const open = (name: string) => {
    const id = rows[name]?.api_id;
    if (id) navigate(`/clube/${id}`);
    else onFallbackPick?.(name);
  };

  return (
    <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4" data-testid="seus-clubes">
      <h2 className="mb-3 text-lg font-black uppercase">{t("painel.my_clubs")}</h2>
      <div className="flex flex-wrap gap-3">
        {names.map((n, i) => (
          <button
            key={n}
            onClick={() => open(n)}
            aria-label={n}
            title={n}
            data-testid={i === 0 ? "club-heart" : "club-sympathy"}
            className="relative flex h-[68px] w-[68px] items-center justify-center rounded-full bg-white shadow-lg active:scale-95"
            style={i === 0 ? { boxShadow: `0 0 0 3px ${accent}` } : undefined}
          >
            <ClubLogo src={rows[n]?.escudo_url ?? undefined} alt={n} clubName={n} size="md" />
            {i === 0 && (
              <span className="absolute -right-1 -top-1 flex h-6 w-6 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent }}>
                <Heart className="h-3.5 w-3.5 fill-current" />
              </span>
            )}
          </button>
        ))}
      </div>
    </section>
  );
}
