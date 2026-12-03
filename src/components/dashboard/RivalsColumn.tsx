/**
 * [CAMINHO]: src/components/dashboard/RivalsColumn.tsx
 * [MÓDULO]: TIMES RIVAIS — UNIFICAÇÃO E RECUPERAÇÃO DE ESCUDOS
 * [LOG]: Removida dependência de blocos redundantes. Busca direta no cache.
 */
import { Swords, Megaphone, Loader2 } from "lucide-react";
import { useState } from "react";
import { useRivals } from "@/hooks/useRivals";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { LeadersPodium, type PodiumEntry } from "@/components/stats/LeadersPodium";
import { percentText } from "@/lib/vote-visibility";


export default function RivalsColumn({ clubName, refCode, primaryColor = "#ff6200" }: any) {
  const { t } = useTranslationApp();
  const [shareOpen, setShareOpen] = useState(false);
  const { rivals, ownVotes, loading } = useRivals(clubName);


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
