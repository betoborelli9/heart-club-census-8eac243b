/**
 * [CAMINHO]: src/components/dashboard/RivalsColumn.tsx
 * [MÓDULO]: TIMES RIVAIS — UNIFICAÇÃO E RECUPERAÇÃO DE ESCUDOS
 * [LOG]: Removida dependência de blocos redundantes. Busca direta no cache.
 */
import { Swords, Megaphone, Loader2 } from "lucide-react";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { norm as normalizeName } from "@/lib/rivalries";
import { LeadersPodium, type PodiumEntry } from "@/components/stats/LeadersPodium";
import { percentText } from "@/lib/vote-visibility";

type RivalItem = {
  name: string;
  logo: string | null;
  city?: string | null;
  country?: string | null;
  source?: "cache" | "api" | "missing";
  votes?: number;
};

export default function RivalsColumn({ clubName, refCode, primaryColor = "#ff6200" }: any) {
  const { t } = useTranslationApp();
  const [rivals, setRivals] = useState<RivalItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [ownVotes, setOwnVotes] = useState(0);

  useEffect(() => {
    let cancelled = false;

    const fetchRivals = async () => {
      if (!clubName) {
        setRivals([]);
        return;
      }

      setLoading(true);

      // 1) INSTANTÂNEO: tenta cache local em clubes_cache.rivais — mas só usa
      // se foi validado pela IA (pesquisa real) há menos de 60 dias. Rivais
      // salvos há mais tempo (ou nunca validados pela IA) são tratados como
      // "vazios" abaixo, disparando uma nova pesquisa real em vez de repetir
      // pra sempre uma lista antiga/incompleta.
      const STALE_MS = 60 * 24 * 60 * 60 * 1000;
      const { data: cacheRow } = await supabase
        .from("clubes_cache")
        .select("rivais, atualizado_em")
        .ilike("nome", clubName)
        .maybeSingle();

      const ownNameNorm = normalizeName(clubName);
      const updatedAt = (cacheRow as any)?.atualizado_em ? new Date((cacheRow as any).atualizado_em).getTime() : 0;
      const isFresh = updatedAt > 0 && Date.now() - updatedAt < STALE_MS;
      const cachedNames: string[] = isFresh && Array.isArray((cacheRow as any)?.rivais)
        ? ((cacheRow as any).rivais as string[]).filter(
            (n) => Boolean(n) && normalizeName(n) !== ownNameNorm,
          )
        : [];

      const renderWithVotes = async (baseList: RivalItem[]) => {
        const rivalNames = baseList.map((r) => r.name);
        let votesMap: Record<string, number> = {};
        if (rivalNames.length) {
          // o próprio time entra na conta para o pódio (a vela do torcedor)
          const { data: counts } = await supabase.rpc("get_votes_count_by_clubs_fuzzy" as any, {
            p_club_names: [clubName, ...rivalNames],
          });
          (counts || []).forEach((row: any) => {
            votesMap[row.clube_nome] = Number(row.votes) || 0;
          });
        }
        if (cancelled) return;
        setOwnVotes(votesMap[clubName] || 0);
        setRivals(baseList.map((r) => ({ ...r, votes: votesMap[r.name] || 0 })));
      };

      if (cachedNames.length) {
        // 1a) match exato
        const { data: clubsExact } = await supabase
          .from("clubes_cache")
          .select("nome, escudo_url, cidade, pais")
          .in("nome", cachedNames);

        const resolved = new Map<string, any>();
        (clubsExact || []).forEach((c: any) => resolved.set(c.nome, c));

        // 1b) fallback fuzzy: usa apenas o token MAIS distintivo (nome próprio)
        // Ex.: "Botafogo de Futebol e Regatas" → token "botafogo" → casa com "Botafogo".
        const STOP = new Set([
          "sport","club","clube","de","da","do","dos","das","e","futebol",
          "esporte","esportes","sociedade","associacao","association","football","fc",
          "cf","ec","sc","ac","u19","u20","u23","regatas","regata","atletico",
          "atletica","gremio","real","city","united","junior","juniors","the",
        ]);
        const tokenize = (n: string) =>
          n.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
            .split(/[^a-z0-9]+/)
            .filter((t) => t.length > 2 && !STOP.has(t))
            .sort((a, b) => b.length - a.length);

        const missing = cachedNames.filter((n) => !resolved.has(n));
        await Promise.all(
          missing.map(async (fullName) => {
            const tokens = tokenize(fullName);
            if (!tokens.length) return;
            // Tenta token mais distintivo (mais longo) e escolhe a linha mais curta.
            const primary = tokens[0];
            const { data: hits } = await supabase
              .from("clubes_cache")
              .select("nome, escudo_url, cidade, pais")
              .ilike("nome", `%${primary}%`)
              .limit(10);
            // Nunca deixa o "match aproximado" resolver pro próprio time do
            // coração (ex.: "Club Atlético de Madrid" casando com "Real
            // Madrid" só porque os dois têm "Madrid" no nome).
            const safeHits = (hits || []).filter((h: any) => normalizeName(h.nome) !== ownNameNorm);
            if (safeHits.length) {
              const best = [...safeHits].sort((a: any, b: any) => a.nome.length - b.nome.length)[0];
              resolved.set(fullName, best);
              return;
            }
            // FALLBACK AUTOMÁTICO: consulta search-clubs (cache + API-Football)
            // para puxar o escudo de clubes ainda não persistidos no cache.
            try {
              const { data: apiHits } = await supabase.functions.invoke("search-clubs", {
                body: { query: fullName },
              });
              const list = Array.isArray(apiHits) ? apiHits : [];
              if (list.length) {
                const wantNorm = fullName.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                const best = list
                  .filter((c: any) => c?.logo && normalizeName(c?.name) !== ownNameNorm)
                  .sort((a: any, b: any) => {
                    const an = (a.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                    const bn = (b.name || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
                    const sa = an.includes(wantNorm) || wantNorm.includes(an) ? 0 : 1;
                    const sb = bn.includes(wantNorm) || wantNorm.includes(bn) ? 0 : 1;
                    return sa - sb || an.length - bn.length;
                  })[0];
                if (best) {
                  resolved.set(fullName, {
                    nome: best.name,
                    escudo_url: best.logo,
                    cidade: best.city,
                    pais: best.country,
                  });
                }
              }
            } catch (e) {
              console.warn("[RivalsColumn] fallback search-clubs falhou:", fullName, e);
            }
          }),
        );

        const baseList: RivalItem[] = cachedNames.slice(0, 4).map((name) => {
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
        return;
      }


      // 2) FALLBACK: sem cache válido (vazio ou desatualizado) → consultar
      // Gemini/Wikipedia via edge function, forçando pesquisa nova quando o
      // motivo foi apenas "estava desatualizado" (senão a função reaproveita
      // o mesmo cache velho internamente e nada muda).
      const { data, error } = await supabase.functions.invoke("get-rivals", {
        body: { club_name: clubName, force_refresh: !isFresh },
      });
      if (cancelled) return;

      if (error) {
        console.error("[RivalsColumn] get-rivals", error);
        setRivals([]);
      } else {
        const details = Array.isArray((data as any)?.rivalDetails) ? (data as any).rivalDetails : [];
        const names = Array.isArray((data as any)?.rivals) ? (data as any).rivals : [];
        const baseList: RivalItem[] = (details.length ? details : names.map((name: string) => ({ name, logo: null })))
          .filter((r: RivalItem) => r?.name && normalizeName(r.name) !== ownNameNorm)
          .slice(0, 4);
        await renderWithVotes(baseList);
      }
      setLoading(false);
    };

    fetchRivals();
    return () => {
      cancelled = true;
    };
  }, [clubName]);

  // PÓDIO EM VELAS: o time do torcedor + os 2 rivais mais fortes; 1º no meio e mais alto, 2º à esquerda, 3º à direita.
  // A porcentagem é a fatia de cada um entre os que aparecem (nada de número de votos).
  const group = [{ name: clubName as string, logo: null as string | null, votes: ownVotes, mine: true }, ...rivals.slice(0, 2).map((r) => ({ name: r.name, logo: r.logo, votes: r.votes ?? 0, mine: false }))]
    .sort((x, y) => y.votes - x.votes);
  const groupTotal = group.reduce((acc, g) => acc + g.votes, 0);
  const entries: PodiumEntry[] = group.map((g) => ({ club: g.name, logo: g.logo ?? undefined, pct: percentText(g.votes, groupTotal), isMine: g.mine }));

  return (
    <section className="space-y-4 rounded-[28px] border border-white/10 bg-zinc-950 p-5" data-testid="rivals-podium">
      <header className="mb-1">
        <h2 className="flex items-center gap-2 text-lg font-black uppercase">
          <Swords className="h-5 w-5" style={{ color: primaryColor }} />
          {t("rivals.title")}
        </h2>
        <p className="mt-1 text-sm text-white/60">{t("rivals.subtitle")}</p>
      </header>

      {loading ? (
        <div className="flex items-center justify-center gap-2 py-6 text-[10px] font-black uppercase italic text-white/35">
          <Loader2 className="h-3.5 w-3.5 animate-spin" style={{ color: primaryColor }} />
          {t("rivals.validating")}
        </div>
      ) : rivals.length === 0 ? (
        <div className="py-6 text-center text-[10px] font-black uppercase italic text-white/25">{t("rivals.empty")}</div>
      ) : (
        <>
          <LeadersPodium entries={entries} accent={primaryColor} variant="rivals" />
          <button
            onClick={() => setShareOpen(true)}
            className="mx-auto flex items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold active:scale-95"
            style={{ backgroundColor: `${primaryColor}26`, color: primaryColor }}
            data-testid="rivals-cta"
          >
            <Megaphone className="h-4 w-4" /> {t("rivals.call_friends")}
          </button>
        </>
      )}
      <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={refCode} />
    </section>
  );
}
