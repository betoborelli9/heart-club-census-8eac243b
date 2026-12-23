/**
 * [CAMINHO]: src/components/stats/RankingShareCard.tsx
 * [MÓDULO]: A imagem do ranking que vai para o WhatsApp (pedido do Beto, 17/12/2026): pódio com os 3 primeiros,
 * do 4º ao 10º em lista com barra, o clube do torcedor destacado (se estiver fora do top 10, aparece embaixo
 * na posição dele) e a mesma assinatura da imagem da Tabela (logo + votenoseutime.com.br).
 * Desenhada fora da tela, em largura fixa, só na hora de compartilhar (ShareButton da Tabela).
 * Cores: só laranja, branco e cinza (sem cor de rival).
 */
import { forwardRef } from "react";
import { Crown } from "lucide-react";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { LogoPart, SHARE_SITE, SHARE_WIDTH } from "@/components/clube/tabela/ShareCard";
import { cn } from "@/lib/utils";

export type RankingShareRow = {
  club: string;
  /** Posição já com empate resolvido (quem tem os mesmos votos fica na mesma posição). */
  rank: number;
  tie: boolean;
  /** Número grande da direita: votos ("152") ou a fatia ("47%"), conforme a regra dos números. */
  value: string;
  /** Linha pequena embaixo do número (a fatia, quando o grande são os votos). */
  sub?: string | null;
  /** 0–1, tamanho da barra. */
  bar: number;
  logo?: string;
  mine: boolean;
};

function Crest({ row, size }: { row: RankingShareRow; size: number }) {
  return (
    <span
      className={cn("grid flex-none place-items-center rounded-full bg-white", row.mine && "ring-[3px] ring-hc-orange")}
      style={{ width: size, height: size }}
    >
      <ClubLogo src={row.logo || undefined} alt={row.club} clubName={row.club} className="!h-[74%] !w-[74%] !bg-transparent object-contain" loading="eager" />
    </span>
  );
}

const SPOT_ORDER = { 1: "order-2", 2: "order-1", 3: "order-3" } as const;

/** Um lugar do pódio. A imagem de compartilhar e a página Ranking (onPage) usam este mesmo desenho. */
export function PodiumSpot({ row, place, onPage = false }: { row: RankingShareRow | undefined; place: 1 | 2 | 3; onPage?: boolean }) {
  const { t } = useTranslationApp();
  if (!row) return <div className={cn("flex-1", SPOT_ORDER[place])} />;
  const first = place === 1;
  return (
    <div className={cn("flex min-w-0 flex-1 flex-col items-center", SPOT_ORDER[place])} data-testid={onPage ? (row.mine ? "my-row" : "rank-row") : `share-podium-${place}`} data-place={place}>
      {first && <Crown className="mb-1 h-6 w-6 fill-current text-hc-orange" aria-hidden />}
      <Crest row={row} size={first ? 84 : 66} />
      <p className={cn("mt-2 w-full truncate px-1 text-center leading-tight", first ? "text-[17px] font-extrabold" : "text-[15px] font-bold", row.mine && "text-hc-orange-text")}>
        {clubDisplayName(row.club)}
        {onPage && row.mine && <span className="sr-only"> · {t("ranking.new.your_team")}</span>}
      </p>
      <p className={cn("font-display font-extrabold tabular-nums leading-none", first ? "mt-1 text-[30px]" : "mt-1 text-[24px]")} data-testid={onPage ? (row.sub != null ? "row-votes" : "row-share") : undefined}>{row.value}</p>
      {row.sub && <p className={onPage ? "text-[13px] text-hc-muted" : "text-[12px] text-hc-muted"} data-testid={onPage ? "row-share" : undefined}>{row.sub}</p>}
      {onPage && row.tie && <p className="text-[13px] text-hc-muted">{t("ranking.new.tie")}</p>}
      {/* degrau do pódio */}
      <div
        className={cn(
          "mt-2 flex w-full items-start justify-center rounded-t-[14px] pt-2 font-display font-extrabold",
          first ? "h-[78px] bg-hc-orange text-[34px] text-white" : place === 2 ? "h-[56px] bg-white/[.16] text-[28px]" : "h-[42px] bg-white/[.10] text-[26px]",
        )}
      >
        {row.rank}º
      </div>
    </div>
  );
}

function ListRow({ row, tieLabel }: { row: RankingShareRow; tieLabel: string }) {
  return (
    <li className={cn("flex items-center gap-3 rounded-[14px] px-3 py-2.5", row.mine ? "border border-hc-orange bg-[#1f1409]" : "")} data-testid={row.mine ? "share-mine" : "share-row"}>
      <span className={cn("w-8 flex-none text-center font-display text-[22px] font-extrabold", row.mine ? "text-hc-orange-text" : "text-hc-muted")}>{row.rank}</span>
      <Crest row={row} size={40} />
      <div className="min-w-0 flex-1">
        <p className="flex min-w-0 items-baseline gap-1.5 text-[16px]">
          <span className="truncate font-semibold">{clubDisplayName(row.club)}</span>
          {row.tie && <span className="flex-none text-[12px] text-hc-muted">· {tieLabel}</span>}
        </p>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/[.08]">
          <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.round(row.bar * 100))}%`, background: row.mine ? "var(--hc-orange)" : "#8E8E96" }} />
        </div>
      </div>
      <div className="w-14 flex-none text-right leading-tight">
        <p className="font-display text-[22px] font-extrabold tabular-nums">{row.value}</p>
        {row.sub && <p className="text-[12px] text-hc-muted">{row.sub}</p>}
      </div>
    </li>
  );
}

const RankingShareCard = forwardRef<
  HTMLDivElement,
  {
    /** "Ranking global", "Ranking do Brasil", "Ranking de simpatia"… */
    title: string;
    /** "Clube do coração", "2º time do coração"… */
    subtitle: string;
    /** Até 10 linhas, do 1º ao último. */
    top: RankingShareRow[];
    /** O clube do torcedor quando está fora do top 10 (aparece embaixo, na posição dele). */
    mine?: RankingShareRow | null;
    /** Quantos clubes há no ranking inteiro. */
    total: number;
    /** Nota de rodapé ("A porcentagem é a fatia dos votos do Heart Club…"). */
    note?: string | null;
  }
>(function RankingShareCard({ title, subtitle, top, mine, total, note }, ref) {
  const { t } = useTranslationApp();
  const rest = top.slice(3);
  const more = total - top.length - (mine ? 1 : 0);
  return (
    <div ref={ref} className="space-y-3 bg-hc-bg p-[18px] text-hc-text" style={{ width: SHARE_WIDTH }} data-testid="ranking-share-card">
      {/* cabeçalho: logo + título */}
      <div className="flex items-center gap-4">
        <span className="flex h-14 w-14 flex-none items-center justify-center overflow-hidden rounded-full bg-hc-surface">
          <LogoPart x={81} y={66} w={223} h={196} height={36} />
        </span>
        <div className="min-w-0">
          <p className="text-[12px] font-extrabold uppercase tracking-[.12em] text-hc-orange">{t("ranking.new.share_top10")}</p>
          <p className="font-display text-[30px] font-extrabold uppercase leading-none">{title}</p>
          <p className="mt-1 text-[13px] text-hc-muted">{subtitle}</p>
        </div>
      </div>

      {/* pódio: 2º · 1º · 3º */}
      <div className="rounded-card border border-white/[.07] bg-hc-surface px-3 pt-4" data-testid="share-podium">
        <div className="flex items-end gap-2">
          <PodiumSpot row={top[0]} place={1} />
          <PodiumSpot row={top[1]} place={2} />
          <PodiumSpot row={top[2]} place={3} />
        </div>
      </div>

      {(rest.length > 0 || mine) && (
        <ul className="space-y-0.5 overflow-hidden rounded-card border border-white/[.07] bg-hc-surface p-2">
          {rest.map((r) => <ListRow key={r.club} row={r} tieLabel={t("ranking.new.tie")} />)}
          {mine && (
            <>
              <li aria-hidden className="py-0.5 text-center text-[16px] leading-none text-hc-muted">⋯</li>
              <ListRow row={mine} tieLabel={t("ranking.new.tie")} />
            </>
          )}
        </ul>
      )}

      {more > 0 && <p className="text-center text-[13px] text-hc-muted">{t("ranking.new.share_more", { n: more })}</p>}
      {note && <p className="px-2 text-center text-[11px] leading-snug text-hc-muted">{note}</p>}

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

export default RankingShareCard;
