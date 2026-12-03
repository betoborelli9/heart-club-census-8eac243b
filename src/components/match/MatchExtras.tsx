/**
 * [CAMINHO]: src/components/match/MatchExtras.tsx
 * [MÓDULO]: Extras do "Próximo jogo" no Painel (visual novo): Chance de vitória, Últimos 5 jogos e o Palpite ("quem vence?").
 *  - Chance de vitória: estimativa do Heart Club pelos gols da temporada dos dois times (src/lib/win-chances.ts). Com poucos jogos, some.
 *  - Últimos 5: V / E / D do time do torcedor, da temporada que o site já guarda (função club-season, com cache no servidor).
 *  - Palpite: 1 toque, 1 por jogo. Só depois de palpitar aparece o que a torcida acha (em %). Nunca é "aposta".
 *  Master e simulação de torcedor novo: o palpite não é gravado (os dados de controle do Master não são tocados).
 */
import { useEffect, useMemo, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { isMasterEmail } from "@/lib/master";
import { useTranslation } from "react-i18next";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { percentText } from "@/lib/vote-visibility";
import { seasonGuesses, winChances, type TeamGoals } from "@/lib/win-chances";
import type { Fixture } from "@/hooks/useHeartClubFixture";

type Form = "V" | "E" | "D";
type Season = { goals: TeamGoals; form: Form[] } | null;
type Pick = "home" | "draw" | "away";
type Result = { home: number; draw: number; away: number; total: number; mine: Pick | null };

async function loadSeason(teamId: number, leagueId: number, dateIso: string): Promise<Season> {
  for (const season of seasonGuesses(dateIso)) {
    try {
      const { data, error } = await supabase.functions.invoke("club-season", { body: { teamId, leagueId, season } });
      const s = (data as any)?.summary;
      if (error || !s || (data as any)?.error) continue;
      return {
        goals: { played: Number(s.played) || 0, goalsFor: Number(s.goalsFor) || 0, goalsAgainst: Number(s.goalsAgainst) || 0 },
        form: Array.isArray(s.form) ? (s.form as Form[]).slice(-5) : [],
      };
    } catch {
      /* tenta a temporada anterior */
    }
  }
  return null;
}

export default function MatchExtras({ fixture, teamId }: { fixture: Fixture; teamId?: number | null }) {
  const { t } = useTranslation();
  const { user, realUser, simActive } = useUser() as any;
  const ours = teamId && fixture.away.id === teamId ? "away" : "home";
  // cor do time do torcedor (cores oficiais do cadastro; nunca verde no Vila Nova etc. — vem do cadastro)
  const accent = useTeamPalette(ours === "home" ? fixture.home.name : fixture.away.name).palette.accent;
  const [home, setHome] = useState<Season>(null);
  const [away, setAway] = useState<Season>(null);
  const [mine, setMine] = useState<Pick | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [saving, setSaving] = useState(false);
  const noWrite = !user?.id || simActive || isMasterEmail(realUser?.email ?? user?.email);

  useEffect(() => {
    let off = false;
    setHome(null);
    setAway(null);
    void (async () => {
      const [h, a] = await Promise.all([
        loadSeason(fixture.home.id, fixture.league.id, fixture.date),
        loadSeason(fixture.away.id, fixture.league.id, fixture.date),
      ]);
      if (off) return;
      setHome(h);
      setAway(a);
    })();
    return () => {
      off = true;
    };
  }, [fixture.id, fixture.home.id, fixture.away.id, fixture.league.id, fixture.date]);

  // Palpite já dado antes? (e o resultado da torcida)
  useEffect(() => {
    let off = false;
    setMine(null);
    setResult(null);
    if (!user?.id || simActive) return;
    void (async () => {
      try {
        const { data } = await (supabase as any).rpc("palpites_resultado", { p_fixture: fixture.id });
        if (off || !data) return;
        setResult(data as Result);
        setMine((data as Result).mine);
      } catch {
        /* sem palpite ainda */
      }
    })();
    return () => {
      off = true;
    };
  }, [fixture.id, user?.id, simActive]);

  const chances = useMemo(() => winChances(home?.goals, away?.goals), [home, away]);
  const form = (ours === "home" ? home : away)?.form ?? [];

  const choose = async (pick: Pick) => {
    if (mine || saving) return;
    setMine(pick);
    if (noWrite) return; // teste do Master / sem login: só mostra, não grava
    setSaving(true);
    try {
      const { error } = await (supabase as any).from("palpites").insert({ user_id: user.id, fixture_id: fixture.id, pick });
      if (!error || (error as any).code === "23505") {
        const { data } = await (supabase as any).rpc("palpites_resultado", { p_fixture: fixture.id });
        if (data) {
          setResult(data as Result);
          setMine((data as Result).mine ?? pick);
        }
      } else {
        setMine(null);
      }
    } finally {
      setSaving(false);
    }
  };

  const names = { home: fixture.home.name, draw: t("match.draw"), away: fixture.away.name };
  const mineSide = ours === "home" ? "home" : "away";
  const seg = (side: Pick) => (side === mineSide ? accent : side === "draw" ? "#3a3a3f" : "#5a5a62");
  const FORM_BG: Record<Form, string> = { V: accent, E: "#5a5a62", D: "#0a0a0a" };

  return (
    <div className="mt-3 space-y-4 rounded-[28px] border border-white/10 bg-zinc-950 p-4 text-white" data-testid="match-extras">
      {chances && (
        <div data-testid="win-chances">
          <p className="text-xs font-black uppercase tracking-widest text-white/55">{t("match.win_chance")}</p>
          <div className="mt-2 flex h-3 w-full gap-[3px] overflow-hidden rounded-full">
            {(["home", "draw", "away"] as Pick[]).map((s) => (
              <span key={s} className="h-full" style={{ width: `${Math.max(chances[s], 2)}%`, backgroundColor: seg(s) }} />
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-2 text-sm">
            {(["home", "draw", "away"] as Pick[]).map((s) => (
              <span key={s} className={`min-w-0 truncate ${s === mineSide ? "font-black text-white" : "text-white/65"}`} data-testid={`chance-${s}`}>
                {names[s]} {chances[s]}%
              </span>
            ))}
          </div>
          <p className="mt-1 text-[10px] text-white/35">{t("match.win_chance_note")}</p>
        </div>
      )}

      {form.length > 0 && (
        <div className="flex items-center justify-between gap-3" data-testid="last5">
          <p className="text-xs font-black uppercase tracking-widest text-white/55">{t("match.last5")}</p>
          <div className="flex gap-2">
            {form.map((f, i) => (
              <span
                key={i}
                className="flex h-9 w-9 items-center justify-center rounded-full text-sm font-black text-white"
                style={{ backgroundColor: FORM_BG[f], boxShadow: f === "D" ? "inset 0 0 0 1px rgba(255,255,255,0.35)" : undefined }}
                data-testid="form-dot"
              >
                {f}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className="rounded-2xl border p-3" style={{ borderColor: `${accent}66` }} data-testid="palpite">
        <div className="flex items-center justify-between">
          <p className="text-base font-black">🔮 {t("match.guess_title")}</p>
          <span className="text-xs text-white/45">{mine ? t("match.guess_done") : t("match.guess_one_tap")}</span>
        </div>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {(["home", "draw", "away"] as Pick[]).map((s) => {
            const pct = result ? percentText(result[s], result.total) : null;
            const chosen = mine === s;
            return (
              <button
                key={s}
                onClick={() => choose(s)}
                disabled={!!mine || saving}
                aria-pressed={chosen}
                data-testid={`pick-${s}`}
                className="min-h-12 rounded-2xl border border-white/10 px-1 py-2 text-sm font-bold leading-tight disabled:opacity-100"
                style={chosen ? { backgroundColor: accent, color: "#fff", borderColor: accent } : { backgroundColor: "#18181b" }}
              >
                <span className="block truncate">{names[s]}</span>
                {mine && pct && <span className="block text-xs font-black opacity-90" data-testid={`pick-pct-${s}`}>{pct}</span>}
              </button>
            );
          })}
        </div>
        {!mine && <p className="mt-2 text-xs text-white/50">{t("match.guess_hint")}</p>}
      </div>
    </div>
  );
}
