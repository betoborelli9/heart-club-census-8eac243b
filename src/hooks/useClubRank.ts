/**
 * [CAMINHO]: src/hooks/useClubRank.ts
 * [MÓDULO]: Posição do clube no ranking global do censo e fatia dos votos (mesma função do Ranking: get_ranking_with_growth).
 * Só leitura. Usado nos números do hero do Início.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { norm } from "@/lib/rivalries";

export type ClubRank = { position: number | null; votes: number | null; total: number };

export function rankOf(rows: { club: string; votes: number }[], clubName: string): ClubRank {
  const total = rows.reduce((a, r) => a + (Number(r.votes) || 0), 0);
  const i = rows.findIndex((r) => norm(r.club) === norm(clubName));
  return { position: i >= 0 ? i + 1 : null, votes: i >= 0 ? Number(rows[i].votes) || 0 : null, total };
}

export function useClubRank(clubName?: string | null): ClubRank | null {
  const [rank, setRank] = useState<ClubRank | null>(null);
  useEffect(() => {
    if (!clubName) return;
    let off = false;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("get_ranking_with_growth" as any, { p_level: "global", p_value: null, p_limit: 1000 } as any);
        if (off) return;
        setRank(error || !Array.isArray(data) ? null : rankOf((data as any[]).map((r) => ({ club: r.club, votes: Number(r.votes) })), clubName));
      } catch {
        if (!off) setRank(null);
      }
    })();
    return () => {
      off = true;
    };
  }, [clubName]);
  return rank;
}
