/**
 * [CAMINHO]: src/components/clube/tabela/ShareCard.tsx
 * [MÓDULO]: A imagem que vai para o WhatsApp (roteiro item 6): escudo e campeonato, próximo jogo, a tabela inteira
 * (P, J e as chances, com as faixas e o clube destacado) e a assinatura do Heart Club com votenoseutime.com.br.
 * É desenhada fora da tela, em largura fixa, só na hora de compartilhar.
 */
import { forwardRef } from "react";
import { ClubLogo } from "@/components/ClubLogo";
import logo from "@/assets/logo-384.png";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { roundLabel } from "@/lib/competition-phase";
import type { StandingRow, TableMatch, TableZone } from "@/lib/table-view";
import StandingsGrid, { type GridChances } from "./StandingsGrid";

export const SHARE_WIDTH = 540;
export const SHARE_SITE = "votenoseutime.com.br";

/** Recorte de um pedaço da logo oficial (o coração ou o nome), para a assinatura ficar deitada. */
export function LogoPart({ x, y, w, h, height, label }: { x: number; y: number; w: number; h: number; height: number; label?: string }) {
  const k = height / h;
  return (
    <span className="relative block flex-none overflow-hidden" style={{ width: w * k, height }}>
      <img
        src={logo}
        alt={label ?? ""}
        loading="eager"
        className="absolute max-w-none mix-blend-screen"
        style={{ width: 384 * k, height: 384 * k, left: -x * k, top: -y * k }}
      />
    </span>
  );
}

function NextMatch({ match, teamId, primary }: { match: TableMatch; teamId: number; primary: string }) {
  const { t, language } = useTranslationApp();
  const d = new Date(match.date);
  const day = new Intl.DateTimeFormat(language, { weekday: "short", day: "2-digit", month: "2-digit" }).format(d).replace(/[.,]/g, "");
  const hour = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(d);
  const playing = match.goals?.home != null;
  const title = [t(playing ? "competitions.live" : "tabela.next_match"), roundLabel(match.league?.round, language)].filter(Boolean).join(" · ");
  const side = (x: TableMatch["home"]) => (
    <div className="flex w-[140px] flex-none flex-col items-center gap-1.5">
      <ClubLogo src={x.logo || undefined} alt={x.name} clubName={x.name} size="lg" className="!h-14 !w-14 !bg-transparent" loading="eager" />
      <span className={`text-center text-[14px] leading-tight ${x.id === teamId ? "font-bold" : ""}`}>{clubDisplayName(x.name)}</span>
    </div>
  );
  return (
    <div className="rounded-card border bg-hc-surface px-3 py-4" style={{ borderColor: `${primary}66` }} data-testid="share-next">
      <p className="text-center text-[12px] font-extrabold uppercase tracking-[.1em] text-hc-orange">{title}</p>
      <div className="mt-2 flex items-center justify-between">
        {side(match.home)}
        <div className="min-w-0 flex-1 text-center">
          <p className="font-display text-[30px] font-extrabold uppercase leading-none tabular-nums">
            {playing ? `${match.goals!.home} – ${match.goals!.away ?? 0}` : day}
          </p>
          {!playing && <p className="mt-1 text-[12px] leading-snug text-hc-muted">{[hour, match.venue].filter(Boolean).join(" · ")}</p>}
        </div>
        {side(match.away)}
      </div>
    </div>
  );
}

const ShareCard = forwardRef<
  HTMLDivElement,
  {
    club: { id: number; name: string; logo?: string | null };
    /** Campeonato e temporada, ex.: "Série B 2026". */
    title: string;
    /** "Falta 1 rodada" (ou vazio). */
    leftText: string | null;
    match: TableMatch | null;
    rows: StandingRow[];
    zones: TableZone[];
    chances: GridChances | null;
    primary: string;
    highlight: string;
  }
>(function ShareCard({ club, title, leftText, match, rows, zones, chances, primary, highlight }, ref) {
  const { t } = useTranslationApp();
  const subtitle = [t("tabela.title"), leftText?.toLocaleLowerCase()].filter(Boolean).join(" · ");
  return (
    <div ref={ref} className="space-y-3 bg-hc-bg p-[18px] text-hc-text" style={{ width: SHARE_WIDTH }} data-testid="share-card">
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 flex-none items-center justify-center rounded-full bg-white">
          <ClubLogo src={club.logo || undefined} alt={club.name} clubName={club.name} size="md" className="!h-11 !w-11 !bg-transparent" loading="eager" />
        </span>
        <div className="min-w-0">
          <p className="font-display text-[30px] font-extrabold uppercase leading-none">{title}</p>
          <p className="mt-1 text-[13px] text-hc-muted">{subtitle}</p>
        </div>
      </div>

      {match && <NextMatch match={match} teamId={club.id} primary={primary} />}

      <div className="overflow-hidden rounded-card border border-white/[.07] bg-hc-surface py-2">
        <StandingsGrid rows={rows} zones={zones} teamId={club.id} highlight={highlight} chances={chances} stats={["p", "j"]} forImage />
      </div>

      <div className="pt-1 text-center" data-testid="share-signature">
        <div className="flex items-center justify-center gap-3">
          <span className="h-px flex-1 bg-white/15" />
          <LogoPart x={81} y={66} w={223} h={196} height={40} />
          <LogoPart x={45} y={277} w={291} h={45} height={26} label="Heart Club" />
          <span className="h-px flex-1 bg-white/15" />
        </div>
        <p className="mt-2 text-[16px] font-extrabold tracking-[.02em]">{SHARE_SITE}</p>
        <p className="mt-0.5 text-[13px] text-hc-muted">{t("tabela.share_slogan")}</p>
      </div>
    </div>
  );
});

export default ShareCard;
