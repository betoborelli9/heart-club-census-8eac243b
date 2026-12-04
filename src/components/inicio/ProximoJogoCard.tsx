/**
 * [CAMINHO]: src/components/inicio/ProximoJogoCard.tsx
 * [MÓDULO]: "PRÓXIMO JOGO" do Início (mockup aprovado, tela 04): pílula "Campeonato · Rodada", escudos, data grande,
 * contagem em 3 blocos (dias, horas, min) e a transmissão. Mesmos dados de antes (useHeartClubFixture + useMatchCardInfo).
 * Ao vivo e escalações continuam com os cartões de sempre (LiveMatchOverlay / MatchLineupsCard), que já funcionam.
 * O "remover onde assistir" do Master continua igual.
 */
import { useEffect, useState } from "react";
import MatchExtras from "@/components/match/MatchExtras";
import { Link } from "react-router-dom";
import { Trash2, Tv } from "lucide-react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { isMasterEmail } from "@/lib/master";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useHeartClubFixture, type Fixture } from "@/hooks/useHeartClubFixture";
import { useMatchCardInfo } from "@/hooks/useMatchCardInfo";
import { ClubLogo } from "@/components/ClubLogo";
import { LiveMatchOverlay } from "@/components/match/LiveMatchOverlay";
import { MatchLineupsCard } from "@/components/match/MatchLineupsCard";
import { clubDisplayName } from "@/lib/display-names";
import { leagueTitle } from "@/components/inicio/TabelaCard";

const LIVE = new Set(["1H", "2H", "HT", "ET", "BT", "P", "LIVE"]);

/** "Regular Season - 1" → "1"; "Rodada 5" → "5"; outra coisa → null */
export function roundNumber(round?: string | null): string | null {
  const m = String(round ?? "").match(/(\d+)\s*$/);
  return m ? m[1] : null;
}

export function countdownParts(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  return { d: Math.floor(s / 86400), h: Math.floor((s % 86400) / 3600), m: Math.floor((s % 3600) / 60) };
}

export function ProximoJogoCard({ fx }: { fx: ReturnType<typeof useHeartClubFixture> }) {
  const { teamId, upcoming, liveState, lineups, loading } = fx;
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  if (loading) return <div className="h-[300px] animate-pulse rounded-card-lg bg-hc-surface lg:h-full" data-testid="proximo-jogo-skeleton" />;
  if (!upcoming) return <EmptyGame />;
  const diff = new Date(upcoming.date).getTime() - now;
  if (LIVE.has((liveState?.status || upcoming.status) as string)) return <LiveMatchOverlay fixture={upcoming} liveState={liveState} />;
  if (diff <= 40 * 60 * 1000 && lineups?.ready) return <MatchLineupsCard fixture={upcoming} lineups={lineups.data || []} />;
  return <GameCard fixture={upcoming} teamId={teamId} diff={diff} />;
}

/**
 * Palpite + chance de vitória + últimos 5 do próximo jogo, numa faixa logo abaixo do hero e do Próximo jogo.
 * Só aparece quando o cartão mostra o jogo marcado (não ao vivo, não escalação). Antes ficavam em "Mais do seu clube".
 */
export function ProximoJogoExtras({ fx }: { fx: ReturnType<typeof useHeartClubFixture> }) {
  const { teamId, upcoming, liveState, lineups, loading } = fx;
  if (loading || !upcoming) return null;
  if (LIVE.has((liveState?.status || upcoming.status) as string)) return null;
  const diff = new Date(upcoming.date).getTime() - Date.now();
  if (diff <= 40 * 60 * 1000 && lineups?.ready) return null;
  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:px-9 lg:py-7" data-testid="proximo-jogo-extras">
      <MatchExtras fixture={upcoming} teamId={teamId} layout="band" />
    </section>
  );
}

function EmptyGame() {
  const { t } = useTranslationApp();
  return (
    <section className="flex flex-col rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:h-full lg:p-9" data-testid="proximo-jogo-vazio">
      <h2 className="font-display text-[26px] font-bold uppercase lg:text-[30px]">{t("inicio.next_game")}</h2>
      <p className="mt-3 text-[15px] text-hc-muted">{t("inicio.no_game")}</p>
    </section>
  );
}

function GameCard({ fixture, teamId, diff }: { fixture: Fixture; teamId: number | null; diff: number }) {
  const { t, language } = useTranslationApp();
  const info = useMatchCardInfo(fixture, teamId);
  const { realUser, simActive } = useUser() as any;
  const canRemoveWatch = isMasterEmail(realUser?.email) && !simActive;
  const date = new Date(fixture.date);
  const weekday = new Intl.DateTimeFormat(language, { weekday: "short" }).format(date).replace(".", "");
  const dayMonth = new Intl.DateTimeFormat(language, { day: "2-digit", month: "short" }).format(date).replace(".", "").replace(" de ", " ");
  const time = new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit" }).format(date);
  const rn = roundNumber(fixture.league.round);
  const { d, h, m } = countdownParts(diff);
  const canais = info.canais;

  const removeWatch = async () => {
    const { error } = await (supabase as any).rpc("admin_set_fixture_watch", { p_fixture: fixture.id, p_canais: [] });
    if (error) {
      toast.error("Não foi possível remover agora.");
      return;
    }
    info.markRemoved();
    toast.success("Onde assistir removido deste jogo.");
  };

  const team = (side: "home" | "away") => (
    <div className="flex min-w-0 flex-col items-center gap-2 text-center" data-testid={`proximo-jogo-${side}`}>
      <span className="grid h-16 w-16 place-items-center rounded-full bg-hc-surface-3 lg:h-[62px] lg:w-[62px]">
        <ClubLogo src={fixture[side].logo} alt={fixture[side].name} clubName={fixture[side].name} className="!h-[72%] !w-[72%] object-contain" />
      </span>
      <span className="line-clamp-2 text-[15px] font-semibold leading-tight">{clubDisplayName(fixture[side].name)}</span>
    </div>
  );

  return (
    <section className="flex flex-col rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:h-full lg:p-9" data-testid="proximo-jogo">
      <div className="flex items-center justify-between gap-3">
        <h2 className="hidden font-display text-[30px] font-bold uppercase lg:block">{t("inicio.next_game")}</h2>
        <span className="mx-auto rounded-full bg-hc-surface-3 px-3 py-1.5 text-[13px] font-semibold lg:mx-0" data-testid="proximo-jogo-liga">
          {leagueTitle(fixture.league.name)}
          {rn && <> · <span className="lg:hidden">{t("inicio.round", { n: rn })}</span><span className="hidden lg:inline">R{rn}</span></>}
        </span>
      </div>

      {/* celular: escudo | data | escudo; computador: escudos em cima, data embaixo */}
      <div className="mt-4 grid grid-cols-[1fr_auto_1fr] items-center gap-2 lg:mt-7 lg:gap-6">
        {team("home")}
        <div className="text-center">
          <div className="font-display text-[34px] font-extrabold uppercase leading-none lg:hidden">{dayMonth}</div>
          <div className="mt-1 text-sm capitalize text-hc-muted lg:hidden">
            {weekday} · {time}
          </div>
          <span className="hidden text-hc-muted lg:inline" aria-hidden>
            ×
          </span>
        </div>
        {team("away")}
      </div>
      <div className="mt-6 hidden text-center font-display text-[38px] font-extrabold uppercase leading-none lg:block" data-testid="proximo-jogo-data">
        {weekday}, {dayMonth} · {time}
      </div>

      <div className="mt-4 flex justify-center gap-2" data-testid="proximo-jogo-contagem" aria-label={`${d} ${t("inicio.days")}, ${h} ${t("inicio.hours")}, ${m} ${t("inicio.min")}`}>
        {[
          [d, t("inicio.days")],
          [h, t("inicio.hours")],
          [m, t("inicio.min")],
        ].map(([v, l]) => (
          <div key={String(l)} className="w-16 rounded-[14px] bg-hc-surface-2 py-2 text-center lg:w-[70px]">
            <div className="font-display text-[26px] font-extrabold leading-none text-hc-orange-text lg:text-[32px]">{v}</div>
            <div className="mt-0.5 text-[12px] text-hc-muted lg:text-[13px]">{l}</div>
          </div>
        ))}
      </div>

      {!info.hideWatch && canais !== null && (
        <p className="mt-4 flex flex-wrap items-center justify-center gap-1.5 text-center text-sm text-hc-muted" data-testid="proximo-jogo-tv">
          <Tv className="h-4 w-4 flex-none lg:hidden" aria-hidden />
          {canais.length > 0 ? t("inicio.tv_on", { list: canais.join(", ") }) : t("inicio.tv_tbc")}
          {canRemoveWatch && canais.length > 0 && (
            <button onClick={removeWatch} className="ml-1 inline-flex items-center gap-1 rounded-full bg-hc-surface-3 px-2 py-0.5 text-[11px] font-bold" aria-label="Remover onde assistir">
              <Trash2 className="h-3 w-3" /> remover
            </button>
          )}
        </p>
      )}
    </section>
  );
}

/** Título "PRÓXIMO JOGO · Ver agenda" que fica fora do cartão no celular. */
export function ProximoJogoTitle() {
  const { t } = useTranslationApp();
  return (
    <div className="mb-3 flex items-center justify-between lg:hidden">
      <h2 className="font-display text-[26px] font-bold uppercase">{t("inicio.next_game")}</h2>
      <Link to="/jogos" className="text-[15px] font-semibold text-hc-orange-text">
        {t("inicio.see_schedule")}
      </Link>
    </div>
  );
}
