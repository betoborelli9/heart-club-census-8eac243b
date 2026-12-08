/**
 * [CAMINHO]: src/components/match/MatchExtras.tsx
 * [MÓDULO]: Extras do "Próximo jogo" (fica DENTRO do cartão Próximo jogo do Início, visual novo): Chance de vitória, Últimos 5 jogos e o Palpite ("quem vence?").
 *  - Chance de vitória: estimativa do Heart Club pelos gols da temporada dos dois times (src/lib/win-chances.ts). Com poucos jogos, some.
 *  - Últimos 5: V / E / D do time do torcedor, da temporada que o site já guarda (função club-season, com cache no servidor).
 *  - Palpite: 1 toque, 1 por jogo. Só depois de palpitar aparece o que a torcida acha (em %). Nunca é "aposta".
 *  Master e simulação de torcedor novo: o palpite não é gravado (os dados de controle do Master não são tocados).
 */
import { useEffect, useMemo, useState } from "react";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";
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

export default function MatchExtras({ fixture, teamId, layout = "stack" }: { fixture: Fixture; teamId?: number | null; layout?: "stack" | "band" }) {
  const band = layout === "band";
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

  const hasSide = !!chances || form.length > 0;
  // faixa só com o palpite (antes da temporada): pergunta à esquerda, botões à direita
  const solo = band && !hasSide;
  return (
    <div className={band && hasSide ? "space-y-5 lg:grid lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] lg:items-center lg:gap-10 lg:space-y-0" : "space-y-5"} data-testid="match-extras">
      {chances && (
        <div data-testid="win-chances">
          <p className="text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("match.win_chance")}</p>
          <div className="mt-2.5 flex h-2.5 w-full gap-[3px] overflow-hidden rounded-full">
            {(["home", "draw", "away"] as Pick[]).map((s, i) => (
              <span key={s} className="hc-bar hc-in h-full first:rounded-l-full last:rounded-r-full" style={{ width: `${Math.max(chances[s], 2)}%`, backgroundColor: seg(s), ["--i" as any]: i }} />
            ))}
          </div>
          <div className="mt-2 flex justify-between gap-2 text-[14px]">
            {(["home", "draw", "away"] as Pick[]).map((s) => (
              <span key={s} className={`min-w-0 truncate ${s === mineSide ? "font-bold text-hc-text" : "text-hc-muted"}`} data-testid={`chance-${s}`}>
                {clubDisplayName(names[s])} <span className="tabular-nums">{chances[s]}%</span>
              </span>
            ))}
          </div>
          <p className="mt-1 text-[12px] text-hc-faint">{t("match.win_chance_note")}</p>
        </div>
      )}

      {form.length > 0 && (
        <div className={band ? "flex items-center justify-between gap-3 lg:flex-col lg:items-start" : "flex items-center justify-between gap-3"} data-testid="last5">
          <p className="text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("match.last5")}</p>
          <div className="flex gap-1.5">
            {form.map((f, i) => (
              <span
                key={i}
                className="hc-pop grid h-8 w-8 place-items-center rounded-full text-[13px] font-bold"
                style={{
                  backgroundColor: f === "V" ? accent : f === "E" ? "#3F3F46" : "transparent",
                  color: f === "V" ? readableOn(accent) : "#F5F5F5",
                  boxShadow: f === "D" ? "inset 0 0 0 1.5px rgba(255,255,255,0.28)" : undefined,
                  ["--i" as any]: i,
                }}
                data-testid="form-dot"
              >
                {f}
              </span>
            ))}
          </div>
        </div>
      )}

      <div className={cn(band ? "lg:order-first" : "rounded-card bg-hc-surface-2 p-4", solo && "lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,540px)] lg:grid-rows-[auto_auto] lg:items-center lg:gap-x-10")} data-testid="palpite">
        <div className={cn("flex items-center justify-between gap-3", solo && "lg:col-start-1 lg:row-start-1 lg:justify-start lg:self-end")}>
          <p className={cn("text-[16px] font-bold", solo && "lg:font-display lg:text-[24px] lg:uppercase lg:leading-tight")}>{t("match.guess_title")}</p>
          <span className="rounded-full bg-hc-surface-3 px-2.5 py-1 text-[12px] font-semibold text-hc-muted">{mine ? t("match.guess_done") : t("match.guess_one_tap")}</span>
        </div>
        <div className={cn("mt-3 grid grid-cols-3 gap-2", solo && "lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0")}>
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
                className={`hc-press min-h-[52px] rounded-field border px-1.5 py-2 text-[14px] font-semibold leading-tight disabled:cursor-default ${chosen ? "hc-glass" : "border-white/[.1] bg-hc-surface-3"}`}
                style={chosen ? { backgroundColor: accent, color: readableOn(accent), borderColor: accent } : undefined}
              >
                <span className="block truncate">{clubDisplayName(names[s])}</span>
                {mine && pct && (
                  <span className="mt-0.5 block text-[13px] font-bold tabular-nums opacity-90" data-testid={`pick-pct-${s}`}>
                    {pct}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        {!mine && <p className={cn("mt-2.5 text-[13px] text-hc-muted", solo && "lg:col-start-1 lg:row-start-2 lg:mt-1 lg:self-start lg:text-[15px]")}>{t("match.guess_hint")}</p>}
      </div>
    </div>
  );
}

/** Texto preto ou branco sobre a cor do time (o que der mais contraste). */
function readableOn(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex || "");
  if (!m) return "#FFFFFF";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  });
  const L = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return L > 0.4 ? "#0B0B0C" : "#FFFFFF";
}
