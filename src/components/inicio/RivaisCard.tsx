/**
 * [CAMINHO]: src/components/inicio/RivaisCard.tsx
 * [MÓDULO]: "DE OLHO NOS RIVAIS" do Início (mockup aprovado, tela 04): o clube do torcedor + TODOS os rivais (ordem do dono: nenhum
 * fica de fora, seja 1 ou 10), sempre do mais votado para o menos votado (o clube do torcedor entra na posição em que
 * estiver; empate em ordem alfabética), cada um com barra
 * (o clube em laranja), a frase "Sua torcida está N votos à frente do maior rival." e "Convidar torcedores" (mesmo convite de antes).
 * Regra do dono: até o censo passar de 10.000 votos, no lugar do número aparece a porcentagem entre os que aparecem e a frase sem número.
 */
import { useState } from "react";
import { Loader2 } from "lucide-react";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import type { useRivals } from "@/hooks/useRivals";
import { clubDisplayName } from "@/lib/display-names";
import { percentText } from "@/lib/vote-visibility";

export type RivalRow = { name: string; logo: string | null; votes: number; mine: boolean };

/** Chave do texto e número da frase de vantagem. */
export function leadSentence(rows: RivalRow[], showNumbers: boolean): { key: string; count?: number } | null {
  const mine = rows.find((r) => r.mine);
  const others = rows.filter((r) => !r.mine);
  if (!mine || !others.length) return null;
  const best = Math.max(...others.map((o) => o.votes));
  const diff = mine.votes - best;
  if (diff === 0) return { key: "inicio.tied" };
  const dir = diff > 0 ? "ahead" : "behind";
  if (!showNumbers) return { key: `inicio.${dir}` };
  const n = Math.abs(diff);
  return n === 1 ? { key: `inicio.${dir}_by_one` } : { key: `inicio.${dir}_by`, count: n };
}

export function RivaisCard({ clubName, crest, refCode, showNumbers, data }: { clubName: string; crest: string | null; refCode?: string | null; showNumbers: boolean; data: ReturnType<typeof useRivals> }) {
  const { t } = useTranslationApp();
  const { rivals, ownVotes, loading } = data;
  const [shareOpen, setShareOpen] = useState(false);

  const rows: RivalRow[] = [{ name: clubName, logo: crest, votes: ownVotes, mine: true }, ...rivals.map((r) => ({ name: r.name, logo: r.logo, votes: r.votes ?? 0, mine: false }))].sort(
    (a, b) => b.votes - a.votes || clubDisplayName(a.name).localeCompare(clubDisplayName(b.name), "pt-BR"),
  );
  const max = Math.max(1, ...rows.map((r) => r.votes));
  const total = rows.reduce((a, r) => a + r.votes, 0);
  const lead = leadSentence(rows, showNumbers);

  return (
    <section data-testid="rivais-card">
      <h2 className="mb-3 font-display text-[26px] font-bold uppercase lg:hidden">{t("inicio.rivals_title")}</h2>
      <div className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[18px] lg:h-full lg:p-8">
        <h2 className="mb-5 hidden font-display text-[30px] font-bold uppercase lg:block">{t("inicio.rivals_title")}</h2>
        {!loading && rivals.length > 0 && <p className="mb-3 text-[14px] text-hc-muted" data-testid="rivais-escopo">{t("inicio.rivals_scope")}</p>}
        {loading ? (
          <p className="flex items-center gap-2 py-6 text-sm text-hc-muted">
            <Loader2 className="h-4 w-4 animate-spin" /> {t("inicio.rivals_loading")}
          </p>
        ) : rivals.length === 0 ? (
          <p className="py-6 text-sm text-hc-muted">{t("inicio.rivals_empty")}</p>
        ) : (
          <ul>
            {rows.map((r) => {
              const value = showNumbers ? r.votes.toLocaleString("pt-BR") : percentText(r.votes, total) ?? "0%";
              return (
                <li key={r.name} className="border-b border-white/[.07] py-4 first:pt-1 last:border-0" data-testid={r.mine ? "rival-row-mine" : "rival-row"}>
                  <div className="flex items-center gap-3">
                    <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-3">
                      <ClubLogo src={r.logo ?? undefined} alt={r.name} clubName={r.name} className="!h-[72%] !w-[72%] object-contain" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-[17px] font-semibold">{clubDisplayName(r.name)}</span>
                    <span className="font-display text-[28px] font-extrabold leading-none" data-testid="rival-value">
                      {value}
                    </span>
                  </div>
                  <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-hc-surface-3">
                    <div className={r.mine ? "h-full rounded-full bg-hc-orange" : "h-full rounded-full bg-hc-muted/70"} style={{ width: `${Math.max(4, Math.round((r.votes / max) * 100))}%` }} />
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {lead && (
          <p className="mt-3 hidden text-[17px] leading-snug lg:block [&_b]:font-semibold [&_b]:text-hc-orange-text" data-testid="rivais-frase" dangerouslySetInnerHTML={{ __html: t(lead.key, { count: lead.count }) }} />
        )}
        {rivals.length > 0 && (
          <button type="button" onClick={() => setShareOpen(true)} className="hc-press mt-5 hidden h-[60px] w-full items-center justify-center rounded-full bg-hc-orange text-[17px] font-bold text-hc-on-orange lg:flex" data-testid="rivais-convidar">
            {t("inicio.invite")}
          </button>
        )}
      </div>
      {lead && (
        <p className="mt-3 px-1 text-[15px] leading-snug lg:hidden [&_b]:font-semibold [&_b]:text-hc-orange-text">
          <span dangerouslySetInnerHTML={{ __html: t(lead.key, { count: lead.count }) }} /> {t("inicio.invite_more")}
        </p>
      )}
      {rivals.length > 0 && (
        <button type="button" onClick={() => setShareOpen(true)} className="hc-press mt-3 flex h-[52px] w-full items-center justify-center rounded-full bg-hc-surface-2 text-[15px] font-bold lg:hidden" data-testid="rivais-convidar-mobile">
          {t("inicio.invite")}
        </button>
      )}
      <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={refCode} />
    </section>
  );
}
