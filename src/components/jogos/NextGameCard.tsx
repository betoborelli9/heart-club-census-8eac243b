/**
 * [CAMINHO]: src/components/jogos/NextGameCard.tsx
 * [MÓDULO]: Cartão grande do próximo jogo em "PRÓXIMOS JOGOS" (mockup aprovado, tela 05): data e hora, pílula "Campeonato · R1",
 * os dois escudos com "VS", e embaixo o estádio e a transmissão ("Transmissão a confirmar" quando ainda não há canal).
 * Estádio e canais vêm do banco, como no Início (useMatchCardInfo). Tocar num time abre a Página do clube.
 */
import { CalendarDays, MapPin, Tv } from "lucide-react";
import { ClubLogo } from "@/components/ClubLogo";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useMatchCardInfo } from "@/hooks/useMatchCardInfo";
import type { Fixture } from "@/hooks/useHeartClubFixture";
import type { DayGame } from "@/hooks/useDayGames";
import { roundNumber } from "@/components/inicio/ProximoJogoCard";
import { leagueTitle } from "@/components/inicio/TabelaCard";
import { gameWhen } from "@/components/jogos/GameLine";
import { clubDisplayName } from "@/lib/display-names";

export function toFixture(g: DayGame): Fixture {
  return {
    id: g.fixture_id,
    date: g.kickoff,
    status: g.status,
    league: { id: g.league_id, name: g.league_name || "", logo: g.league_logo || "", round: g.round || "" },
    home: { id: g.home_id ?? 0, name: g.home_name || "", logo: g.home_logo || "" },
    away: { id: g.away_id ?? 0, name: g.away_name || "", logo: g.away_logo || "" },
  };
}

export default function NextGameCard({ g, mainTeamId, onOpenTeam }: { g: DayGame; mainTeamId?: number | null; onOpenTeam: (teamId: number, leagueId: number, season: number | null) => void }) {
  const { t, language } = useTranslationApp();
  const info = useMatchCardInfo(toFixture(g), mainTeamId);
  const rn = roundNumber(g.round);
  const league = leagueTitle(g.league_name || "");
  const canais = info.canais;

  const Side = ({ id, name, logo }: { id: number | null; name: string | null; logo: string | null }) => (
    <button type="button" onClick={() => id && onOpenTeam(id, g.league_id, g.season)} className="hc-press flex min-w-0 flex-1 flex-col items-center gap-3" aria-label={name || ""}>
      <span className="grid h-[72px] w-[72px] place-items-center rounded-full bg-hc-surface-3 lg:h-20 lg:w-20">
        <ClubLogo src={logo || undefined} alt={name || ""} clubName={name || undefined} className="!h-[72%] !w-[72%] object-contain" />
      </span>
      <span className="max-w-full truncate text-[19px] font-semibold lg:text-[20px]">{clubDisplayName(name || "")}</span>
    </button>
  );

  return (
    <article className="rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-7" data-testid="next-game-card">
      <div className="flex items-center justify-between gap-3 text-[15px] text-hc-muted lg:text-base">
        <span className="flex min-w-0 items-center gap-2.5">
          <CalendarDays className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
          <span className="truncate">{gameWhen(g.kickoff, language)}</span>
        </span>
        {league && (
          <span className="flex-none rounded-full bg-hc-surface-2 px-3.5 py-1.5 text-[15px] font-semibold text-hc-text-2">
            {league}
            {rn && ` · R${rn}`}
          </span>
        )}
      </div>
      <div className="mt-5 flex items-center gap-2">
        <Side id={g.home_id} name={g.home_name} logo={g.home_logo} />
        <span className="flex-none font-display text-[34px] font-extrabold text-[var(--hc-off)]">VS</span>
        <Side id={g.away_id} name={g.away_name} logo={g.away_logo} />
      </div>
      <div className="mt-5 flex items-center justify-between gap-3 border-t border-white/[.07] pt-4 text-[15px] text-hc-muted lg:text-base">
        <span className="flex min-w-0 items-center gap-2">
          {info.stadium && (
            <>
              <MapPin className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
              <span className="truncate" data-testid="next-game-stadium">{info.stadium}</span>
            </>
          )}
        </span>
        {!info.hideWatch && canais !== null && (
          <span className="flex min-w-0 items-center gap-2" data-testid="next-game-watch">
            <Tv className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
            <span className="truncate">{canais.length ? canais.join(", ") : t("jogos.watch_tbc")}</span>
          </span>
        )}
      </div>
    </article>
  );
}
