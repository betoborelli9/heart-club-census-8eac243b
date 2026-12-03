/**
 * [CAMINHO]: src/components/mapa/useClubInfos.ts
 * [MÓDULO]: Escudo e cores oficiais de vários clubes de uma vez (cadastro `clubes_cache`) para a tela "Quem manda no mundo?".
 * `useClubInfos(["Vila Nova","Flamengo"])` → { "Vila Nova": { crest, palette }, ... }. Sem cor no cadastro: laranja do Heart Club.
 * Cache em memória: cada clube é buscado uma vez só.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CLUBS_DATA } from "@/clubes-data";
import { teamPalette, type TeamPalette } from "@/lib/team-palette";

export type ClubInfo = { crest: string | null; palette: TeamPalette };

const cache = new Map<string, ClubInfo>();
const fallbackInfo = (name: string): ClubInfo => ({
  crest: CLUBS_DATA.find((c) => c.nome === name)?.logoUrl || null,
  palette: teamPalette(null),
});

export function useClubInfos(names: string[]): Record<string, ClubInfo> {
  const key = [...new Set(names.filter(Boolean))].sort().join("|");
  const [, bump] = useState(0);

  useEffect(() => {
    const list = key ? key.split("|") : [];
    const missing = list.filter((n) => !cache.has(n));
    if (!missing.length) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await (supabase as any)
          .from("clubes_cache")
          .select("nome, escudo_url, cor_primaria, cor_secundaria, cor_terciaria, cor_quarta")
          .in("nome", missing);
        const rows: any[] = Array.isArray(data) ? data : [];
        for (const name of missing) {
          // pode haver mais de uma linha com o mesmo nome: vale a que tem escudo e cor
          const mine = rows
            .filter((r) => r?.nome === name)
            .sort((a, b) => Number(!!b.escudo_url) + Number(!!b.cor_primaria) - (Number(!!a.escudo_url) + Number(!!a.cor_primaria)));
          const row = mine[0];
          cache.set(
            name,
            row ? { crest: row.escudo_url || fallbackInfo(name).crest, palette: teamPalette(row) } : fallbackInfo(name),
          );
        }
      } catch {
        for (const name of missing) if (!cache.has(name)) cache.set(name, fallbackInfo(name));
      }
      if (!off) bump((n) => n + 1);
    })();
    return () => {
      off = true;
    };
  }, [key]);

  const out: Record<string, ClubInfo> = {};
  for (const n of key ? key.split("|") : []) out[n] = cache.get(n) ?? fallbackInfo(n);
  return out;
}
