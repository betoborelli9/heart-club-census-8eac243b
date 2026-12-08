/**
 * [CAMINHO]: src/components/clube/ClubSimulator.tsx
 * [MÓDULO]: SIMULADOR "E se...?" (aba da página do clube): o torcedor coloca placares na próxima rodada (ou em qualquer jogo
 * que falta, inclusive dos adversários) e vê, na hora, a tabela e a posição final provável do clube mudarem.
 * Os números do modelo vêm de league-prognosis; a conta do "E se" roda no celular (src/lib/whatif.ts) e NADA é gravado
 * no servidor — os placares ficam só neste aparelho. É uma simulação, nunca promessa nem aposta.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Info } from "lucide-react";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";
import { clearPrognosisCache, useLeaguePrognosis } from "@/hooks/useLeaguePrognosis";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { ClubLogo } from "@/components/ClubLogo";
import { pctText, zoneColor, zoneLabel } from "@/components/clube/ClubChances";
import { roundNumber, runWhatIf, type Pick, type WGame, type WTeam } from "@/lib/whatif";
import { orderByExpected } from "@/lib/projected-order";
import type { TieRule } from "../../../supabase/functions/_shared/prognosis";

type TeamP = WTeam & { name: string; logo: string | null; remaining: number; dist: number[] };
type RemGame = WGame & { r: string | null; date: string; hn: string; an: string; hl: string | null; al: string | null; live: { gh: number; ga: number; el: number | null; st: string } | null };
type Zone = { label: string; positions: number[] };
type GroupP = { group: string | null; unsupported?: string; teams?: TeamP[]; zones?: Zone[]; remaining?: RemGame[]; meta?: { rule?: string } };
type Payload = { supported: boolean; groups: GroupP[] };

/** Só para testes. */
export const clearSimulatorCache = clearPrognosisCache;

type Mode = "round" | "mine" | "all";
type Raw = Record<number, { h: string; a: string }>;

const storageKey = (leagueId: number, season: number, teamId: number) => `hc-whatif:${leagueId}:${season}:${teamId}`;

export default function ClubSimulator({ teamId, leagueId, season, accent = "#ff6200" }: { teamId: number; leagueId: number; season: number; accent?: string }) {
  const { t, language } = useTranslationApp();
  // Recalcula sozinho a cada gol ou mudança de placar no campeonato
  const { data, error } = useLeaguePrognosis<Payload>(leagueId, season);
  const [mode, setMode] = useState<Mode>("round");
  const [view, setView] = useState<"now" | "final">("now");
  const [raw, setRaw] = useState<Raw>({});
  const [applied, setApplied] = useState<Record<number, Pick>>({});
  const tableRef = useRef<HTMLElement | null>(null);

  // Placares do torcedor: ficam só neste aparelho
  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey(leagueId, season, teamId));
      setRaw(saved ? (JSON.parse(saved) as Raw) : {});
    } catch {
      setRaw({});
    }
  }, [leagueId, season, teamId]);
  const saveRaw = (next: Raw) => {
    setRaw(next);
    try {
      localStorage.setItem(storageKey(leagueId, season, teamId), JSON.stringify(next));
    } catch {
      /* sem armazenamento: segue funcionando só na tela */
    }
  };

  const grp = useMemo(() => data?.groups?.find((g) => !g.unsupported && g.teams?.some((x) => x.id === teamId)) ?? null, [data, teamId]);
  const me = grp?.teams?.find((x) => x.id === teamId) ?? null;
  const total = grp?.teams?.length ?? 0;
  const games = useMemo(() => [...(grp?.remaining ?? [])].sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime()), [grp]);

  // Placares válidos (dois números inteiros)
  const parsed = useMemo(() => {
    const out: Record<number, Pick> = {};
    for (const g of games) {
      const r = raw[g.id];
      if (!r || r.h === "" || r.a === "" || !/^\d{1,2}$/.test(r.h) || !/^\d{1,2}$/.test(r.a)) continue;
      out[g.id] = { h: Number(r.h), a: Number(r.a) };
    }
    return out;
  }, [raw, games]);
  const parsedKey = JSON.stringify(parsed);
  useEffect(() => {
    const id = setTimeout(() => setApplied(parsed), 250);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [parsedKey]);

  const result = useMemo(() => {
    if (!grp?.teams) return null;
    const rule = (grp.meta?.rule === "br" || grp.meta?.rule === "gd" ? grp.meta.rule : "official") as TieRule;
    return runWhatIf(grp.teams, games, applied, rule, 3000);
  }, [grp, games, applied]);

  // Quais jogos mostrar
  // "Próxima rodada": a primeira rodada com jogo por começar; se ela já está quase toda jogada, junta a seguinte até completar uma rodada cheia
  const nextRounds = useMemo(() => {
    const rounds = [...new Set(games.map((g) => roundNumber(g.r)).filter((n): n is number => n != null))].sort((a, b) => a - b);
    const count = (n: number) => games.filter((g) => roundNumber(g.r) === n).length;
    const notStarted = (n: number) => games.some((g) => roundNumber(g.r) === n && !g.live && new Date(g.date).getTime() > Date.now() - 3 * 3600 * 1000);
    const start = Math.max(0, rounds.findIndex(notStarted));
    const need = Math.max(2, Math.floor(total / 2));
    const picked: number[] = [];
    let acc = 0;
    for (const n of rounds.slice(start)) {
      picked.push(n);
      acc += count(n);
      if (acc >= need) break;
    }
    return picked;
  }, [games, total]);
  const shownGames = useMemo(() => {
    if (mode === "mine") return games.filter((g) => g.h === teamId || g.a === teamId);
    if (mode === "all") return games;
    if (!nextRounds.length) return games.slice(0, 10);
    return games.filter((g) => nextRounds.includes(roundNumber(g.r) as number));
  }, [mode, games, teamId, nextRounds]);
  // meu jogo primeiro dentro da lista
  const orderedGames = useMemo(() => {
    if (mode === "all") return shownGames;
    const mineFirst = (a: RemGame, b: RemGame) => Number(b.h === teamId || b.a === teamId) - Number(a.h === teamId || a.a === teamId);
    if (mode === "round") return [...shownGames].sort((a, b) => (roundNumber(a.r) ?? 0) - (roundNumber(b.r) ?? 0) || mineFirst(a, b));
    return [...shownGames].sort(mineFirst);
  }, [shownGames, mode, teamId]);

  if (error) return <p className="py-10 text-center text-[16px] text-hc-muted">{t("chances.error")}</p>;
  if (!data)
    return (
      <div className="space-y-3" data-testid="sim-loading">
        {[0, 1, 2].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-card-lg bg-hc-surface" />
        ))}
      </div>
    );
  if (!data.supported || !grp || !me || !result)
    return (
      <div className="rounded-card-lg border border-white/[.07] bg-hc-surface p-6 text-center" data-testid="sim-unsupported">
        <Info className="mx-auto mb-2 h-6 w-6 text-hc-muted" />
        <p className="text-[16px] text-hc-text-2">{t("sim.unsupported")}</p>
      </div>
    );

  const zones = (grp.zones ?? []).map((z) => ({ ...z, name: zoneLabel(leagueId, z, total, language), color: zoneColor(`${z.label} ${zoneLabel(leagueId, z, total, language)}`) }));
  const colorAt = (pos: number) => zones.find((z) => z.positions.includes(pos))?.color ?? null;
  const pickedCount = Object.keys(applied).length;
  const distMe = result.dist.get(teamId) ?? me.dist;
  const modeOf = (d: number[]) => d.indexOf(Math.max(...d)) + 1;
  // Sem nenhum placar, vale a posição do modelo (a do "Sem placares"): a re-simulação local tem sorteio próprio e poderia dar outra
  const likely = Object.keys(applied).length ? modeOf(distMe) : modeOf(me.dist);
  const likelyBase = modeOf(me.dist);
  const myNowPos = result.table.find((r) => r.id === teamId)?.pos ?? me.position;

  // Linhas de chances (mesma lógica do resumo da aba Chances), com a diferença para o cenário sem palpites
  // Mesmas regras da aba Chances: a faixa do meio "Goiano (Relegation)" (1º até antes da queda) não vira linha com nome em
  // inglês, e o mata-mata do título que começa no 1º vira "Passar para os playoffs (top N)".
  const isPO = (z: { label: string; name: string }) => /play-?\s?offs?/i.test(`${z.label} ${z.name}`);
  const topZ = zones
    .filter((z) => z.positions[z.positions.length - 1] !== total)
    .map((z) => {
      const rel = /relegation|rebaix|descenso/i.test(`${z.label} ${z.name}`);
      // "1º–11º ou melhor" = não cair: mesma conta, com o nome certo
      if (rel && !isPO(z)) return { ...z, name: t("chances.stay"), fixed: true };
      if (z.positions[0] === 1 && isPO(z) && !rel) return { ...z, name: t("chances.reach_playoffs", { n: z.positions[z.positions.length - 1] }), fixed: true };
      return z;
    })
    .sort((a, b) => a.positions[0] - b.positions[0]);
  const bottomZ = zones.find((z) => z.positions[z.positions.length - 1] === total);
  const covered = new Set(zones.flatMap((z) => z.positions));
  const neutralPos = Array.from({ length: total }, (_, i) => i + 1).filter((p) => !covered.has(p));
  const sumUp = (d: number[], ps: number[]) => ps.reduce((a, p) => a + (d[p - 1] ?? 0), 0);
  const cumUp = (d: number[], upTo: number) => d.slice(0, upTo).reduce((a, b) => a + b, 0);
  const isRelegation = (z: { label: string; name: string }) => /relegation|rebaix|descenso/i.test(`${z.label} ${z.name}`);
  type Line = { key: string; color: string; title: string; now: number; base: number };
  const lines: Line[] = [
    ...topZ.map((z, i): Line => {
      const last = z.positions[z.positions.length - 1];
      return i === 0
        ? { key: z.label, color: z.color, title: "fixed" in z ? z.name : t("chances.sum_zone", { zone: z.name }), now: sumUp(distMe, z.positions), base: sumUp(me.dist, z.positions) }
        : { key: z.label, color: "fixed" in z ? "var(--hc-success)" : z.color, title: "fixed" in z ? z.name : t("chances.sum_atleast", { zone: z.name }), now: cumUp(distMe, last), base: cumUp(me.dist, last) };
    }),
    ...(neutralPos.length ? [{ key: "__neutral", color: "#a1a1aa", title: t("chances.sum_neutral"), now: sumUp(distMe, neutralPos), base: sumUp(me.dist, neutralPos) } as Line] : []),
    ...(bottomZ
      ? [{ key: bottomZ.label, color: bottomZ.color, title: isRelegation(bottomZ) ? t("chances.sum_relegation") : t("chances.sum_zone", { zone: bottomZ.name }), now: sumUp(distMe, bottomZ.positions), base: sumUp(me.dist, bottomZ.positions) } as Line]
      : []),
  ];

  // Tabela mostrada: "se fosse hoje" com os placares, ou "final provável"
  const byId = new Map((grp.teams ?? []).map((x) => [x.id, x]));
  const meanPos = (id: number) => (result.dist.get(id) ?? []).reduce((acc, p, i) => acc + p * (i + 1), 0);
  const finalOrder = orderByExpected(grp.teams ?? [], grp.meta?.rule, (x) => result.expPoints.get(x.id) ?? 0, (x) => meanPos(x.id));
  const rows =
    view === "now"
      ? result.table.map((r) => ({ pos: r.pos, id: r.id, delta: r.delta, big: r.points, sub: `${t("sim.j")} ${r.played} · ${t("sim.sg")} ${r.gd > 0 ? `+${r.gd}` : r.gd}` }))
      : finalOrder.map((tm, i) => ({ pos: i + 1, id: tm.id, delta: tm.position - (i + 1), big: String(Math.round(result.expPoints.get(tm.id) ?? 0)), sub: `${pctText(result.dist.get(tm.id)?.[i] ?? 0)} ${t("sim.here")}` }));

  const setScore = (id: number, side: "h" | "a", v: string) => {
    const clean = v.replace(/\D/g, "").slice(0, 2);
    const cur = raw[id] ?? { h: "", a: "" };
    const next = { ...raw, [id]: { ...cur, [side]: clean } };
    if (next[id].h === "" && next[id].a === "") delete next[id];
    saveRaw(next);
  };
  const dateFmt = (iso: string) => {
    const d = new Date(iso);
    const wd = new Intl.DateTimeFormat(language, { weekday: "short" }).format(d).replace(".", "");
    const dm = new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit" }).format(d);
    return `${wd.charAt(0).toUpperCase()}${wd.slice(1)}, ${dm}`;
  };
  const roundOf = (g: RemGame) => roundNumber(g.r);
  const card = "rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-6";
  const h3 = "mb-3 font-display text-[22px] font-extrabold uppercase lg:text-[24px]";
  const chip = (on: boolean) => cn("hc-press h-11 shrink-0 rounded-full border px-3.5 text-[15px] font-semibold lg:px-5 lg:text-[16px]", on ? "border-white bg-white text-black" : "border-white/[.1] text-hc-text-2");
  const scoreBox = (filled: boolean, mine: boolean) =>
    cn(
      "h-12 w-12 flex-none rounded-[14px] border bg-hc-bg text-center font-display text-[24px] font-extrabold tabular-nums text-hc-text placeholder:text-hc-muted focus:border-hc-orange focus:outline-none",
      filled || mine ? "border-hc-orange" : "border-white/[.12]",
    );

  // função (não componente): assim o campo não é recriado a cada tecla
  const teamLine = ({ id, name, logo, side, g, mine }: { id: number; name: string; logo: string | null; side: "h" | "a"; g: RemGame; mine: boolean }) => (
    <div className="flex items-center gap-3">
      <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-hc-surface-3">
        <ClubLogo src={logo || undefined} alt={name} clubName={name} className="!h-[72%] !w-[72%] object-contain" />
      </span>
      <span className={cn("min-w-0 flex-1 truncate text-[18px]", id === teamId ? "font-semibold text-hc-text" : "text-hc-text")}>{clubDisplayName(name)}</span>
      <input
        inputMode="numeric"
        pattern="[0-9]*"
        maxLength={2}
        placeholder="–"
        value={(raw[g.id] ?? { h: "", a: "" })[side]}
        onChange={(e) => setScore(g.id, side, e.target.value)}
        aria-label={name}
        data-testid={side === "h" ? "sim-in-h" : "sim-in-a"}
        className={scoreBox(!!applied[g.id], mine)}
      />
    </div>
  );

  return (
    <div className="space-y-5" data-testid="simulator">
      {/* Resultado em tempo real enquanto o torcedor preenche (fica preso no topo ao rolar) */}
      <div className="sticky top-2 z-10 lg:top-[88px]" data-testid="sim-bar">
        <div className="rounded-card-lg border border-hc-orange/60 bg-[#1f1409]/95 p-4 backdrop-blur lg:p-6">
          <div className="flex items-center gap-3 lg:gap-4">
          <span className="flex-none font-display text-[56px] font-extrabold leading-none tabular-nums text-hc-orange lg:text-[72px]">{likely}º</span>
          <div className="min-w-0 flex-1 leading-snug">
            <p className="text-[18px] font-bold leading-tight lg:text-[20px]">{pickedCount ? t("sim.with_yours") : t("sim.without")}</p>
            <p className="mt-1 text-[14px] text-hc-text-2 lg:text-[15px]" data-testid="sim-likely">
              {pickedCount ? t("sim.bar_final", { club: clubDisplayName(me.name), pos: likely, base: likelyBase }) : t("sim.bar_none", { club: clubDisplayName(me.name), pos: likely })}
            </p>
          </div>
          <button
            onClick={() => {
              saveRaw({});
              setApplied({});
            }}
            disabled={pickedCount === 0 && Object.keys(raw).length === 0}
            className="hc-press flex h-11 flex-none items-center rounded-full border border-white/[.15] px-4 text-[15px] font-semibold disabled:opacity-40"
            data-testid="sim-clear"
          >
            {t("sim.clear")}
          </button>
          </div>
          <p className="mt-3 border-t border-white/[.08] pt-2.5 text-[13px] text-hc-muted" data-testid="sim-count">
            {pickedCount > 1 ? t("sim.count", { n: pickedCount }) : pickedCount === 1 ? t("sim.count_one") : t("sim.none")} · {t("sim.bar_now", { pos: myNowPos })}
          </p>
        </div>
      </div>

      <p className="text-[16px] leading-relaxed text-hc-muted">{t("sim.intro")}</p>

      <div className="space-y-5 lg:grid lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start lg:gap-6 lg:space-y-0">
        <div className="space-y-4">
          {/* O que mostrar */}
          <div className="no-scrollbar flex gap-2 overflow-x-auto" role="tablist" aria-label={t("sim.title")}>
            {([["round", t("sim.mode_round")], ["mine", t("sim.mode_mine")], ["all", t("sim.mode_all")]] as const).map(([k, label]) => (
              <button key={k} onClick={() => setMode(k)} aria-pressed={mode === k} className={chip(mode === k)} data-testid={`sim-mode-${k}`}>
                {label}
              </button>
            ))}
          </div>

          {/* Jogos */}
          <section data-testid="sim-games">
            {orderedGames.length === 0 && <p className="py-6 text-center text-[16px] text-hc-muted">{t("sim.no_games")}</p>}
            <ul className="space-y-3">
              {orderedGames.map((g, idx) => {
                const mine = g.h === teamId || g.a === teamId;
                const prev = orderedGames[idx - 1];
                const head = mode !== "mine" && roundOf(g) != null && (idx === 0 || roundOf(prev) !== roundOf(g));
                return (
                  <li key={g.id} className="list-none">
                    {head && <p className="pb-1 pt-2 text-[15px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t("sim.round", { n: roundOf(g) })}</p>}
                    <div
                      className={cn("space-y-3 rounded-card-lg border p-4 lg:p-5", mine ? "border-hc-orange bg-[#1f1409]" : "border-white/[.07] bg-hc-surface")}
                      data-testid="sim-game"
                      data-mine={mine ? "1" : "0"}
                    >
                      <div className="flex items-center justify-between text-[15px] text-hc-muted">
                        <span>
                          {dateFmt(g.date)}
                          {mine && <b className="font-semibold text-hc-orange-text"> · {t("sim.my_game")}</b>}
                        </span>
                        {g.live && <span className="font-bold text-red-500">{t("sim.live")} {g.live.gh}-{g.live.ga}</span>}
                      </div>
                      {teamLine({ id: g.h, name: g.hn, logo: g.hl, side: "h", g, mine })}
                      {teamLine({ id: g.a, name: g.an, logo: g.al, side: "a", g, mine })}
                    </div>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="space-y-5">
          {/* Chances com os placares */}
          <section className={card} data-testid="sim-summary">
            <h3 className={h3}>{t("sim.result_title", { club: clubDisplayName(me.name) })}</h3>
            <ul className="space-y-3">
              {lines.map((l) => {
                const d = Math.round((l.now - l.base) * 100);
                return (
                  <li key={l.key} className="flex items-center gap-3" data-testid="sim-line">
                    <span className="w-[4.75rem] flex-none text-right font-display text-[28px] font-extrabold leading-none tabular-nums" style={{ color: l.color }}>{pctText(l.now)}</span>
                    <span className="min-w-0 flex-1 leading-snug">
                      <span className="block text-[16px] font-semibold">{l.title}</span>
                      {pickedCount > 0 && d !== 0 && (
                        <span className="block text-[14px] font-semibold" style={{ color: d > 0 ? "var(--hc-orange-text)" : "#A1A1AA" }} data-testid="sim-delta">
                          {d > 0 ? "▲ +" : "▼ "}
                          {d} {t("sim.pp")}
                        </span>
                      )}
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>

          {/* Tabela */}
          <section ref={tableRef} className={card} data-testid="sim-table">
            <div className="no-scrollbar mb-3 flex gap-2 overflow-x-auto">
              {([["now", t("sim.view_now")], ["final", t("sim.view_final")]] as const).map(([k, label]) => (
                <button key={k} onClick={() => setView(k)} aria-pressed={view === k} className={chip(view === k)} data-testid={`sim-view-${k}`}>
                  {label}
                </button>
              ))}
            </div>
            <p className="mb-3 text-[14px] text-hc-muted">{view === "now" ? t("sim.view_now_sub") : t("sim.view_final_sub")}</p>
            <ul className="space-y-1.5">
              {rows.map((r) => {
                const tm = byId.get(r.id);
                if (!tm) return null;
                const isMe = r.id === teamId;
                return (
                  <li
                    key={r.id}
                    data-testid="sim-row"
                    className={cn("flex min-h-[52px] items-center gap-2 rounded-card border py-1.5 pr-3", isMe ? "border-hc-orange bg-[var(--hc-orange-bg)]" : "border-white/[.07] bg-hc-surface-2")}
                  >
                    <span className="h-9 w-1 flex-none rounded-r" style={{ background: colorAt(r.pos) ?? "transparent" }} />
                    <span className="w-6 text-center text-[14px] font-bold text-hc-text-2">{r.pos}</span>
                    <span className="w-7 text-center text-[12px] font-bold" style={{ color: r.delta > 0 ? "var(--hc-orange-text)" : r.delta < 0 ? "#A1A1AA" : "var(--hc-off)" }} data-testid="sim-delta-pos">
                      {r.delta > 0 ? `▲${r.delta}` : r.delta < 0 ? `▼${-r.delta}` : "–"}
                    </span>
                    <ClubLogo src={tm.logo || undefined} alt={tm.name} clubName={tm.name} size="xs" className="h-6 w-6 flex-none" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[15px] font-semibold">{clubDisplayName(tm.name)}</span>
                      <span className="block truncate text-[12px] text-hc-muted">{r.sub}</span>
                    </span>
                    <span className="min-w-[2.25rem] flex-none text-right text-[16px] font-bold tabular-nums">{r.big}</span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-[13px] text-hc-muted">{t("sim.legend")}</p>
            <p className="mt-0.5 text-[13px] text-hc-muted">{t(grp.meta?.rule === "br" ? "chances.tiebreak_br" : grp.meta?.rule === "gd" ? "chances.tiebreak_gd" : "chances.tiebreak_official")}</p>
          </section>
        </div>
      </div>
    </div>
  );
}
