/**
 * [CAMINHO]: src/hooks/useRivals.ts
 * [MÓDULO]: Rivais do clube + votos de cada um e do próprio clube (os MESMOS números do Ranking, no mundo todo). Mostra na hora a lista já guardada; se ela nunca foi
 * pesquisada (ou há mais de 60 dias), o get-rivals pesquisa sozinho e a tela se atualiza. Usado no "De olho nos rivais" do
 * Início e no pódio antigo.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { norm as normalizeName } from "@/lib/rivalries";
import { rankOf } from "@/hooks/useClubRank";
import { canonicalRival, clubWords, sameClub, searchDue } from "../../supabase/functions/_shared/rivals-review";

export type RivalItem = {
  name: string;
  logo: string | null;
  city?: string | null;
  country?: string | null;
  source?: "cache" | "api" | "missing";
  votes?: number;
};

/** Votos de um clube na lista do Ranking. Mesma busca do número do topo do Início; nome por extenso cai no mesmo clube. */
export function votesFor(ranking: { club: string; votes: number }[], name: string): number {
  const direct = rankOf(ranking, name).votes;
  if (direct != null) return direct;
  const wanted = canonicalRival(name);
  return ranking.filter((r) => sameClub(canonicalRival(r.club), wanted)).reduce((a, r) => a + (Number(r.votes) || 0), 0);
}

export function useRivals(clubName?: string | null) {
  const [rivals, setRivals] = useState<RivalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [ownVotes, setOwnVotes] = useState(0);

  useEffect(() => {
    let cancelled = false;
    // Trocou o clube: some a lista do anterior.
    setRivals([]);
    setOwnVotes(0);

    const fetchRivals = async () => {
      if (!clubName) {
        setRivals([]);
        return;
      }

      setLoading(true);

      // 1) INSTANTÂNEO: mostra o que já está guardado em clubes_cache.rivais.
      const { data: cacheRow } = await supabase
        .from("clubes_cache")
        .select("rivais, rivais_pesquisados_em, pais" as any)
        .ilike("nome", clubName)
        .maybeSingle();

      const ownNameNorm = normalizeName(clubName);
      const cachedNames: string[] = Array.isArray((cacheRow as any)?.rivais)
        ? ((cacheRow as any).rivais as string[])
            .filter(Boolean)
            .map((n) => canonicalRival(n, (cacheRow as any).pais))
            .filter((n) => normalizeName(n) !== ownNameNorm)
        : [];

      const renderWithVotes = async (list: RivalItem[]) => {
        // dois jeitos de escrever o mesmo clube viram uma linha só
        const baseList = list.filter((r, i) => list.findIndex((o) => normalizeName(o.name) === normalizeName(r.name)) === i);
        let ranking: { club: string; votes: number }[] = [];
        if (baseList.length) {
          const { data } = await supabase.rpc("get_ranking_with_growth" as any, { p_level: "global", p_value: null, p_limit: 100000 } as any);
          ranking = (Array.isArray(data) ? (data as any[]) : []).map((r) => ({ club: r.club, votes: Number(r.votes) || 0 }));
        }
        if (cancelled) return;
        // o próprio time entra na conta (a linha do torcedor)
        setOwnVotes(votesFor(ranking, clubName));
        setRivals(baseList.map((r) => ({ ...r, votes: votesFor(ranking, r.name) })));
      };

      if (cachedNames.length) {
        // 1a) match exato
        const { data: clubsExact } = await supabase
          .from("clubes_cache")
          .select("nome, escudo_url, cidade, pais")
          .in("nome", cachedNames);

        const resolved = new Map<string, any>();
        (clubsExact || []).forEach((c: any) => resolved.set(c.nome, c));

        // 1b) Nome escrito de outro jeito ("Goiás Esporte Clube" → "Goias"): procura pela palavra mais marcante, mas só
        // aceita se for o MESMO clube. Sem certeza, o rival aparece sem escudo — nunca com o escudo de outro.
        const same = (found: string | undefined, wanted: string) => !!found && sameClub(found, wanted) && normalizeName(found) !== ownNameNorm;
        const missing = cachedNames.filter((n) => !resolved.has(n));
        await Promise.all(
          missing.map(async (fullName) => {
            const plain = clubWords(fullName).split(" ").sort((x, y) => y.length - x.length)[0];
            if (!plain) return;
            const accented = fullName.split(/[\s()\-]+/).find((w) => clubWords(w) === plain);
            for (const word of [...new Set([plain, accented || plain])]) {
              const { data: hits } = await supabase.from("clubes_cache").select("nome, escudo_url, cidade, pais").ilike("nome", `%${word}%`).limit(50);
              const best = (hits || []).find((c: any) => same(c.nome, fullName));
              if (best) {
                resolved.set(fullName, best);
                return;
              }
            }
            // Ainda não está no cadastro: consulta search-clubs (cache + API-Football) para puxar o escudo.
            try {
              const { data: apiHits } = await supabase.functions.invoke("search-clubs", { body: { query: fullName } });
              const best = (Array.isArray(apiHits) ? apiHits : []).find((c: any) => c?.logo && same(c.name, fullName));
              if (best) resolved.set(fullName, { nome: best.name, escudo_url: best.logo, cidade: best.city, pais: best.country });
            } catch (e) {
              console.warn("[useRivals] search-clubs falhou:", fullName, e);
            }
          }),
        );

        const baseList: RivalItem[] = cachedNames.map((name) => {
          const c = resolved.get(name);
          return {
            // Prefere o nome curto/canônico do cache (evita truncar "AMÉRICA FUTEBOL CLU...")
            name: c?.nome || name,
            logo: c?.escudo_url || null,
            city: c?.cidade || null,
            country: c?.pais || null,
            source: c ? "cache" : "missing",
          };
        });
        await renderWithVotes(baseList);
        setLoading(false);
        if (cancelled || !searchDue((cacheRow as any)?.rivais_pesquisados_em)) return;
      }

      // 2) Sem lista, ou pesquisa vencida: o get-rivals pesquisa sozinho (a lista guardada continua na tela).
      const { data, error } = await supabase.functions.invoke("get-rivals", {
        body: { club_name: clubName },
      });
      if (cancelled) return;

      if (error) {
        console.error("[useRivals] get-rivals", error);
        if (!cachedNames.length) setRivals([]);
      } else {
        const details = Array.isArray((data as any)?.rivalDetails) ? (data as any).rivalDetails : [];
        const names = Array.isArray((data as any)?.rivals) ? (data as any).rivals : [];
        const baseList: RivalItem[] = (details.length ? details : names.map((name: string) => ({ name, logo: null })))
          .filter((r: RivalItem) => r?.name && normalizeName(r.name) !== ownNameNorm);
        await renderWithVotes(baseList);
      }
      setLoading(false);
    };

    fetchRivals();
    return () => {
      cancelled = true;
    };
  }, [clubName]);

  return { rivals, ownVotes, loading };
}
