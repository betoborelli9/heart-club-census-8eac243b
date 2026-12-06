/**
 * [CAMINHO]: src/hooks/useTeamPalette.ts
 * [MÓDULO]: Cores oficiais, escudo e apelido do time (cadastro de clubes) para o visual novo.
 * `useTeamPalette("Vila Nova")` → { palette, crest, nickname, shortName, loaded }. Sem cor no cadastro: laranja do Heart Club.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { teamPalette, type TeamPalette } from "@/lib/team-palette";

export type TeamInfo = {
  palette: TeamPalette;
  crest: string | null;
  nickname: string | null;
  shortName: string | null;
  city: string | null;
  founded: number | null;
  stadium: string | null;
  stadiumCapacity: number | null;
  hasWomenTeam: boolean | null;
  apiId: number | null;
  loaded: boolean;
};

const EMPTY: TeamInfo = { palette: teamPalette(null), crest: null, nickname: null, shortName: null, city: null, founded: null, stadium: null, stadiumCapacity: null, hasWomenTeam: null, apiId: null, loaded: false };
const cache = new Map<string, TeamInfo>();

export function useTeamPalette(clubName?: string | null): TeamInfo {
  const key = (clubName || "").trim().toLowerCase();
  const [info, setInfo] = useState<TeamInfo>(key && cache.has(key) ? cache.get(key)! : EMPTY);

  useEffect(() => {
    if (!key) {
      setInfo(EMPTY);
      return;
    }
    if (cache.has(key)) {
      setInfo(cache.get(key)!);
      return;
    }
    let off = false;
    void (async () => {
      let next: TeamInfo = { ...EMPTY, loaded: true };
      try {
        // vários clubes podem ter nome parecido: vale a linha com escudo e cor preenchidos
        const { data } = await (supabase as any)
          .from("clubes_cache")
          .select("nome_curto, mascote, cidade, fundado, estadio_nome, estadio_capacidade, tem_feminino, api_id, escudo_url, cor_primaria, cor_secundaria, cor_terciaria, cor_quarta")
          .ilike("nome", (clubName || "").trim())
          .order("escudo_url", { ascending: false, nullsFirst: false })
          .order("cor_primaria", { ascending: false, nullsFirst: false })
          .limit(1);
        const row = Array.isArray(data) ? data[0] : null;
        if (row) {
          next = {
            palette: teamPalette(row),
            crest: row.escudo_url || null,
            nickname: (row.mascote && String(row.mascote).trim()) || null,
            shortName: row.nome_curto || null,
            city: row.cidade || null,
            founded: Number(row.fundado) > 1700 ? Number(row.fundado) : null,
            stadium: (row.estadio_nome && String(row.estadio_nome).trim()) || null,
            stadiumCapacity: Number(row.estadio_capacidade) > 0 ? Number(row.estadio_capacidade) : null,
            hasWomenTeam: row.tem_feminino == null ? null : Boolean(row.tem_feminino),
            apiId: Number(row.api_id) > 0 ? Number(row.api_id) : null,
            loaded: true,
          };
        }
      } catch {
        /* sem cadastro: laranja do Heart Club */
      }
      cache.set(key, next);
      if (!off) setInfo(next);
    })();
    return () => {
      off = true;
    };
  }, [key, clubName]);

  return info;
}

/** Só para testes. */
export function __clearTeamPaletteCache() {
  cache.clear();
}
