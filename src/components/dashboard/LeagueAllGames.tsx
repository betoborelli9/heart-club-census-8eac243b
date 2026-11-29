/**
 * [CAMINHO]: src/components/dashboard/LeagueAllGames.tsx
 * [MÓDULO]: "Todos os jogos do campeonato": lista a temporada inteira da competição (jogos feitos e futuros), agrupada
 * por rodada, com os jogos do time do torcedor em destaque. Só busca quando o torcedor abre (edge function
 * league-standings, modo schedule, que lê do nosso cache: no máximo 1 consulta à API por liga a cada 6 h).
 */
import { useMemo, useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { ClubLogo } from "@/components/ClubLogo";
import { roundLabel } from "@/lib/competition-phase";

type Game = {
  id: number;
  date: string;
  st: string;
  h: number;
  a: number;
  gh: number | null;
  ga: number | null;
  hn?: string | null;
  an?: string | null;
  hl?: string | null;
  al?: string | null;
  rd?: string | null;
};

const PLAYED = new Set(["FT", "AET", "PEN"]);

interface Props {
  leagueId: number;
  season: number;
  teamId?: number | null;
}

export default function LeagueAllGames({ leagueId, season, teamId }: Props) {
  const { t, language } = useTranslationApp();
  const [open, setOpen] = useState(false);
  const [games, setGames] = useState<Game[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [onlyMine, setOnlyMine] = useState(false);

  const locale = language === "en" ? "en-US" : language === "es" ? "es-ES" : "pt-BR";

  const toggle = async () => {
    const next = !open;
    setOpen(next);
    if (!next || games) return;
    setFailed(false);
    try {
      const { data, error } = await supabase.functions.invoke("league-standings", { body: { schedule: { leagueId, season } } });
      if (error || !Array.isArray((data as any)?.games)) throw error ?? new Error("sem_jogos");
      setGames((data as any).games as Game[]);
    } catch (err) {
      console.error("[TODOS_OS_JOGOS] falhou", err);
      setFailed(true);
    }
  };

  // Agrupa por rodada, na ordem da data do primeiro jogo de cada rodada.
  const rounds = useMemo(() => {
    const list = (games || [])
      .filter((g) => g.hn && g.an)
      .filter((g) => !onlyMine || !teamId || g.h === teamId || g.a === teamId)
      .sort((x, y) => new Date(x.date).getTime() - new Date(y.date).getTime());
    const map = new Map<string, Game[]>();
    for (const g of list) {
      const key = g.rd || "—";
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(g);
    }
    return [...map.entries()];
  }, [games, onlyMine, teamId]);

  return (
    <div className="space-y-3">
      <button
        type="button"
        onClick={toggle}
        aria-expanded={open}
        data-testid="all-games-toggle"
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-4 py-3 text-[11px] font-black uppercase italic tracking-wide text-white hover:border-white/30"
      >
        <CalendarDays className="h-4 w-4 text-primary" />
        {open ? t("all_games.hide") : t("all_games.show")}
      </button>

      {open && (
        <div className="space-y-3" data-testid="all-games-list">
          {!games && !failed && (
            <div className="flex items-center justify-center gap-2 p-4 text-xs text-white/50">
              <Loader2 className="h-4 w-4 animate-spin" /> {t("all_games.loading")}
            </div>
          )}
          {failed && <p className="p-3 text-center text-xs text-white/50">{t("all_games.error")}</p>}
          {games && games.length === 0 && <p className="p-3 text-center text-xs text-white/50">{t("all_games.empty")}</p>}

          {games && games.length > 0 && teamId && (
            <div className="flex justify-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyMine(false)}
                className={`rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase ${!onlyMine ? "bg-white text-black" : "bg-white/5 text-white/60"}`}
              >
                {t("all_games.all")}
              </button>
              <button
                type="button"
                onClick={() => setOnlyMine(true)}
                className={`rounded-lg px-3 py-1.5 text-[10px] font-bold uppercase ${onlyMine ? "bg-white text-black" : "bg-white/5 text-white/60"}`}
              >
                {t("all_games.mine")}
              </button>
            </div>
          )}

          {rounds.map(([round, list]) => (
            <div key={round} className="rounded-xl border border-white/10 bg-white/[0.02]">
              <p className="border-b border-white/5 px-3 py-2 text-[10px] font-bold uppercase tracking-widest text-white/40">
                {round === "—" ? "" : roundLabel(round, language)}
              </p>
              {list.map((g) => {
                const mine = !!teamId && (g.h === teamId || g.a === teamId);
                const played = PLAYED.has(g.st);
                const dt = new Date(g.date);
                const when = `${dt.toLocaleDateString(locale, { day: "2-digit", month: "2-digit" })} ${dt.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" })}`;
                return (
                  <div
                    key={g.id}
                    className={`grid grid-cols-[1fr_auto_1fr] items-center gap-2 px-3 py-2 text-[11px] ${mine ? "bg-primary/10" : ""}`}
                  >
                    <span className="flex min-w-0 items-center justify-end gap-1.5 text-right">
                      <span className="truncate">{g.hn}</span>
                      <ClubLogo src={g.hl} alt={g.hn} size="xs" />
                    </span>
                    <span className="min-w-[64px] text-center font-mono text-[10px] text-white/70">
                      {played ? `${g.gh ?? "-"} x ${g.ga ?? "-"}` : when}
                    </span>
                    <span className="flex min-w-0 items-center gap-1.5">
                      <ClubLogo src={g.al} alt={g.an} size="xs" />
                      <span className="truncate">{g.an}</span>
                    </span>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
