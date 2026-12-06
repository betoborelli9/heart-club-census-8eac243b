/**
 * [CAMINHO]: src/hooks/useClubRank.ts
 * [MÓDULO]: Posição do clube no ranking global do censo e fatia dos votos (mesma função do Ranking: get_ranking_with_growth).
 * Busca TODOS os clubes votados (p_limit alto; o teto de 200 da função foi retirado na migration
 * 20261206130000_ranking_sem_corte_200.sql): votou, o clube aparece com posição e votos no Dashboard —
 * nunca "some" da lista por passar de 200. O casamento com o nome aceita a variante canônica
 * (ex.: cadastro "Goiânia" × voto "Goiânia Esporte Clube"), como a própria função do ranking agrupa.
 * Só leitura. Usado nos números do hero do Início.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { canonicalClubKey } from "@/lib/canonical-club";
import { norm } from "@/lib/rivalries";

export type ClubRank = { position: number | null; votes: number | null; total: number };

export function rankOf(rows: { club: string; votes: number }[], clubName: string): ClubRank {
  // Ordem do banco já vem por votos desc, mas não confiamos: posição é pela contagem, desc (estável p/ empates).
  const sorted = [...rows].sort((a, b) => (Number(b.votes) || 0) - (Number(a.votes) || 0));
  const total = sorted.reduce((a, r) => a + (Number(r.votes) || 0), 0);
  let i = sorted.findIndex((r) => norm(r.club) === norm(clubName));
  if (i < 0) {
    const key = canonicalClubKey(clubName);
    i = key ? sorted.findIndex((r) => canonicalClubKey(r.club) === key) : -1;
  }
  return { position: i >= 0 ? i + 1 : null, votes: i >= 0 ? Number(sorted[i].votes) || 0 : null, total };
}

export function useClubRank(clubName?: string | null): ClubRank | null {
  const [rank, setRank] = useState<ClubRank | null>(null);
  useEffect(() => {
    if (!clubName) return;
    // Trocou o clube em exibição: não mostra a posição/votos do anterior enquanto carrega.
    setRank(null);
    let off = false;
    void (async () => {
      try {
        const { data, error } = await supabase.rpc("get_ranking_with_growth" as any, { p_level: "global", p_value: null, p_limit: 100000 } as any);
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
