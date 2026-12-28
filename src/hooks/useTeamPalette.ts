/**
 * [CAMINHO]: src/hooks/useTeamPalette.ts
 * [MÓDULO]: Cores oficiais, escudo e apelido do time (cadastro de clubes) para o visual novo.
 * `useTeamPalette("Vila Nova")` → { palette, crest, nickname, shortName, loaded }.
 * Regra do dono: qualquer clube do mundo tem as cores principais no banner e as secundárias nas 3 listras.
 * Por isso, sem cor no `clubes_cache`, volta o comportamento de antes do layout novo (useClubTheme/ClubBanner):
 * tenta `club_colors` e, não achando, chama `enrich-club-colors` (API + IA/Google + escudo) e busca de novo.
 * Só com todas as fontes sem cor é que vale o laranja do Heart Club.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { teamPalette, type TeamPalette } from "@/lib/team-palette";
import { canonicalClubKey, canonicalTokens } from "@/lib/canonical-club";
import { duplicateOf } from "@/lib/duplicate-clubs";
import { fichaColors } from "@/components/clube/ClubFicha";

export type TeamInfo = {
  palette: TeamPalette;
  /** Todas as cores do cadastro (até 4), para a ficha do clube. */
  colors: string[];
  crest: string | null;
  nickname: string | null;
  /** Mascote (bicho/personagem), separado do apelido desde 17/12/2026. */
  mascot: string | null;
  shortName: string | null;
  city: string | null;
  founded: number | null;
  stadium: string | null;
  stadiumCapacity: number | null;
  hasWomenTeam: boolean | null;
  apiId: number | null;
  loaded: boolean;
};

const EMPTY: TeamInfo = { palette: teamPalette(null), colors: [], crest: null, nickname: null, mascot: null, shortName: null, city: null, founded: null, stadium: null, stadiumCapacity: null, hasWomenTeam: null, apiId: null, loaded: false };
const cache = new Map<string, TeamInfo>();
/** Uma tentativa de enriquecimento por clube na sessão (a função também tem trava de 10 min no servidor). */
const enrichAttempted = new Set<string>();

const hashHex = (v: unknown): string => {
  const s = String(v || "").trim();
  return /^#?[0-9a-fA-F]{6}$/.test(s) ? (s.startsWith("#") ? s : `#${s}`) : s;
};

export function useTeamPalette(clubName?: string | null): TeamInfo {
  const key = (clubName || "").trim().toLowerCase();
  const [state, setState] = useState<{ key: string; info: TeamInfo }>({ key, info: (key && cache.get(key)) || EMPTY });

  useEffect(() => {
    if (!key) {
      setState({ key, info: EMPTY });
      return;
    }
    if (cache.has(key)) {
      setState({ key, info: cache.get(key)! });
      return;
    }
    let off = false;
    void (async () => {
      let next: TeamInfo = { ...EMPTY, loaded: true };
      try {
        const trimmed = (clubName || "").trim();
        // vários clubes podem ter nome parecido: vale a linha com escudo e cor preenchidos
        const fetchRow = async (): Promise<any> => {
          const cols = "nome, nome_curto, apelido, mascote, cidade, fundado, estadio_nome, estadio_capacidade, tem_feminino, api_id, escudo_url, cor_primaria, cor_secundaria, cor_terciaria, cor_quarta";
          const { data } = await (supabase as any)
            .from("clubes_cache")
            .select(cols)
            .ilike("nome", trimmed)
            .order("escudo_url", { ascending: false, nullsFirst: false })
            .order("cor_primaria", { ascending: false, nullsFirst: false })
            .limit(1);
          const exact = Array.isArray(data) ? data[0] : null;
          if (exact) return exact;
          // Nome variante: o voto guarda "Goiânia Esporte Clube" e o cadastro pode estar como "Goiânia"
          // (ou vice-versa). Sem este fallback o clube nunca achava a própria linha — e ficava laranja.
          // Só vale se for o MESMO clube. Nunca o "parecido": o Inter Miami chegou a aparecer com o apelido e as
          // cores da Inter de Limeira. Sem certeza (nenhum ou mais de um), fica sem dados e segue para o cadastro novo.
          const canon = canonicalClubKey(trimmed);
          const token = canonicalTokens(trimmed).sort((a, b) => b.length - a.length)[0];
          if (!token) return null;
          const accented = trimmed.split(/[\s()\-]+/).find((w) => canonicalClubKey(w) === token) || token;
          for (const word of new Set([token, accented])) {
            const { data: hits } = await (supabase as any).from("clubes_cache").select(cols).ilike("nome", `%${word}%`).limit(50);
            const same = (Array.isArray(hits) ? hits : []).filter((r: any) => canonicalClubKey(r.nome) === canon && !duplicateOf(r.nome));
            if (same.length === 1) return same[0];
            if (same.length > 1) return null;
          }
          return null;
        };
        let row: any = await fetchRow().catch(() => null);
        if (!teamPalette(row).hasColors) {
          // Sem cor no cadastro: tenta a tabela de cores (como fazia o useClubTheme de antes do layout novo).
          try {
            const { data: cc } = await (supabase as any)
              .from("club_colors")
              .select("primary_color, secondary_color")
              .eq("club_name", trimmed)
              .maybeSingle();
            if (cc?.primary_color) {
              row = { ...(row || {}), cor_primaria: hashHex(cc.primary_color), cor_secundaria: hashHex(cc.secondary_color) || row?.cor_secundaria || null };
            }
          } catch {
            /* sem club_colors: segue para o enriquecimento */
          }
        }
        if (!teamPalette(row).hasColors && trimmed && !/^selecione\b/i.test(trimmed) && !enrichAttempted.has(key)) {
          // Nenhuma fonte com cor: enriquecer (API + IA/Google + escudo) e buscar de novo — regra do dono
          // para qualquer clube do mundo. Uma tentativa por sessão/clube; a função trava 10 min no servidor.
          enrichAttempted.add(key);
          try {
            const { data: enriched } = await supabase.functions.invoke("enrich-club-colors", {
              body: { club_name: trimmed, ...(row?.api_id ? { api_id: Number(row.api_id) } : {}) },
            });
            const club = (enriched as any)?.club;
            if (club && teamPalette(club).hasColors) {
              row = { ...(row || {}), ...club };
            } else {
              const row2 = await fetchRow().catch(() => null);
              if (row2) row = row2;
            }
          } catch {
            /* enriquecimento falhou: vale o que já tinha (sem cor, laranja) */
          }
        }
        if (row) {
          next = {
            palette: teamPalette(row),
            colors: fichaColors(row),
            crest: row.escudo_url || null,
            nickname: (row.apelido && String(row.apelido).trim()) || null,
            mascot: (row.mascote && String(row.mascote).trim()) || null,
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
      if (!off) setState({ key, info: next });
    })();
    return () => {
      off = true;
    };
  }, [key, clubName]);

  // Trocou o clube: enquanto o novo não chega, vale o guardado dele ou "carregando" — nunca o anterior.
  return state.key === key ? state.info : (key && cache.get(key)) || EMPTY;
}

/** Só para testes. */
export function __clearTeamPaletteCache() {
  cache.clear();
  enrichAttempted.clear();
}
