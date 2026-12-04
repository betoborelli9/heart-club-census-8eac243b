/**
 * [CAMINHO]: src/components/clube/ClubChances.tsx
 * [MÓDULO]: CHANCES do clube (aba da página do clube): probabilidade de cada posição final, de cada zona do campeonato
 * (título/1º, acesso, vagas continentais, rebaixamento — as zonas vêm da própria tabela oficial), pontos projetados,
 * pontos de corte, aproveitamento necessário, dificuldade e chance de V/E/D nos jogos que faltam.
 * Os números vêm prontos de league-prognosis (simulação no servidor, compartilhada); o celular só desenha.
 * Estimativa estatística — nunca promete resultado. Sem linguagem de aposta.
 */
import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { HelpCircle, Info, TrendingUp } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLeaguePrognosis } from "@/hooks/useLeaguePrognosis";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { getLeagueRules } from "@/data/leagueRules";
import { ClubLogo } from "@/components/ClubLogo";
import { orderByExpected } from "@/lib/projected-order";
import { displayTablePoints, minReachableGain, nearestReachableTotal } from "@/lib/reachable-points";
import PlayoffSection, { playoffPromotion, type PlayoffSeries } from "./PlayoffSection";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

type TeamP = {
  id: number; name: string; logo: string | null; position: number; points: number; played: number; remaining: number;
  dist: number[]; expPoints: number; p10: number; p90: number; title: number; zoneProb: Record<string, number>; difficulty: number;
  win?: number; gf?: number; ga?: number;
  strength?: number; homePpg?: number | null; awayPpg?: number | null; homeLeft?: number; awayLeft?: number;
};
type RemGame = { id: number; date: string; h: number; a: number; hn: string; an: string; hl: string | null; al: string | null; pH: number; pD: number; pA: number; sh?: number; sa?: number; live: { gh: number; ga: number; el: number | null; st: string } | null };
type Zone = { label: string; positions: number[] };
type GroupP = { group: string | null; unsupported?: string; teams?: TeamP[]; zones?: Zone[]; cutMedian?: number[]; remaining?: RemGame[]; playoff?: { series: PlayoffSeries[] }; meta?: { sims: number; finishedGames: number; remainingGames: number; minPlayed: number; rule?: string } };
type Payload = { supported: boolean; reason?: string | null; league?: { id: number; season: number; name?: string }; groups: GroupP[] };

export const pctText = (p: number) => {
  const v = p * 100;
  if (v > 0 && v < 0.5) return "<1%";
  if (v > 99.5 && v < 100) return ">99%";
  return `${Math.round(v)}%`;
};

const DICT_PT: [RegExp, string][] = [
  [/Promotion Play-offs?/i, "Playoff de acesso"],
  [/Relegation Play-offs?/i, "Playoff de rebaixamento"],
  [/^Relegation.*$/i, "Rebaixamento"],
  [/^Promotion - /i, ""],
  [/^Promotion$/i, "Acesso"],
  [/League phase/gi, "fase de liga"],
  [/Group Stage/gi, "fase de grupos"],
  [/Qualification/gi, "classificatória"],
  [/Play Offs?/gi, "playoffs"],
  [/1\/16-finals/gi, "16-avos"],
  [/1\/8-finals/gi, "oitavas"],
  [/Round of 16/gi, "oitavas"],
];
const DICT_ES: [RegExp, string][] = [
  [/Promotion Play-offs?/i, "Playoff de ascenso"],
  [/Relegation Play-offs?/i, "Playoff de descenso"],
  [/^Relegation.*$/i, "Descenso"],
  [/^Promotion - /i, ""],
  [/^Promotion$/i, "Ascenso"],
  [/League phase/gi, "fase liga"],
  [/Group Stage/gi, "fase de grupos"],
  [/Qualification/gi, "clasificatoria"],
];

/** Nome da zona: preferimos o texto em português das regras que o app já tem; senão traduzimos a descrição da tabela. */
export function zoneLabel(leagueId: number | undefined, zone: Zone, total: number, lang: string): string {
  const rules = getLeagueRules(leagueId);
  if (rules) {
    const z = rules.zones.find((x) => x.match(zone.positions[0], total) && x.match(zone.positions[zone.positions.length - 1], total) && !x.neutral);
    if (z) return z.legend;
  }
  let s = zone.label.trim();
  const dict = lang === "pt" ? DICT_PT : lang === "es" ? DICT_ES : [];
  for (const [re, to] of dict) s = s.replace(re, to);
  return s.replace(/\s{2,}/g, " ").replace(/^[\s-]+|[\s-]+$/g, "") || zone.label;
}

/**
 * Chance de cada faixa, no modo "OU MELHOR": as faixas de cima somam (quem pode subir direto está, por definição, também no G6).
 * A faixa de rebaixamento (a última) fica exata. Com a distribuição por posição a conta é exata; sem ela, somamos as faixas de cima.
 */
export function cumZoneProbs(zones: { label: string; positions: number[] }[], total: number, dist?: number[] | null, zoneProb?: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = {};
  const useDist = !!dist && dist.length >= total && dist.some((v) => v > 0);
  const sorted = [...zones].sort((a, b) => a.positions[0] - b.positions[0]);
  let acc = 0;
  for (const z of sorted) {
    const last = Math.max(...z.positions);
    const isBottom = last === total;
    const exact = useDist ? z.positions.reduce((a, p) => a + ((dist as number[])[p - 1] ?? 0), 0) : zoneProb?.[z.label] ?? 0;
    if (isBottom) {
      out[z.label] = exact;
    } else if (useDist) {
      out[z.label] = (dist as number[]).slice(0, last).reduce((a, b) => a + b, 0);
    } else {
      acc += exact;
      out[z.label] = acc;
    }
  }
  for (const k of Object.keys(out)) out[k] = Math.min(1, out[k]);
  return out;
}

/** Clube neutro: sem chance prática (< 2%) em qualquer objetivo — não vai subir, nem cair, nem brigar por vaga. */
export const NEUTRAL_BELOW = 0.02;
export function isNeutral(zoneProb: Record<string, number> | undefined, title = 0): boolean {
  if (title >= NEUTRAL_BELOW) return false;
  const vals = Object.values(zoneProb ?? {});
  return vals.every((v) => v < NEUTRAL_BELOW);
}

/** Sigla curta da zona para cabeçalho de coluna (ACESSO, PO, REB, UCL…). */
export function zoneShort(name: string): string {
  const n = name.toLowerCase();
  if (/rebaix|relegat|descenso/.test(n)) return "REB";
  if (/play-?off|playoff/.test(n)) return "PO";
  if (/champions/.test(n)) return "UCL";
  if (/libertadores/.test(n)) return "LIB";
  if (/europa/.test(n)) return "UEL";
  if (/conference/.test(n)) return "UECL";
  if (/sudamericana/.test(n)) return "SUL";
  if (/acesso|promotion|ascenso|promo/.test(n)) return "ACESSO";
  return name.slice(0, 4).toUpperCase();
}

export function zoneColor(label: string): string {
  if (/relegation|rebaixa|descenso/i.test(label)) return "#ef4444";
  if (/play-?off/i.test(label)) return "#f59e0b";
  if (/europa|conference|sudamericana|qualification|classificat/i.test(label)) return "#38bdf8";
  return "#22c55e";
}

/** Aproveitamento necessário nos jogos que faltam para chegar ao ponto de corte (null = sem jogos). */
export function amr(cut: number, points: number, remaining: number): { need: number; pct: number | null; done: boolean; impossible: boolean } {
  const need = Math.max(0, Math.ceil(cut) - points);
  if (remaining <= 0) return { need, pct: null, done: need === 0, impossible: need > 0 };
  // o aproveitamento conta os pontos que dá mesmo para fazer (com 1 jogo, "faltam 2" só se alcança vencendo: 3 pontos = 100%)
  const reachable = minReachableGain(need, remaining) ?? need;
  const pct = Math.round((reachable / (3 * remaining)) * 100);
  return { need, pct, done: need === 0, impossible: need > 3 * remaining };
}

function Bar({ p, color }: { p: number; color: string }) {
  return (
    <div className="h-2 flex-1 overflow-hidden rounded-full bg-hc-surface-3">
      <div className="h-full rounded-full" style={{ width: `${Math.max(p > 0 ? 2 : 0, p * 100)}%`, background: color }} />
    </div>
  );
}

export default function ClubChances({
  teamId,
  leagueId,
  season,
  accent = "#ff6200",
  variant = "full",
  leagueName,
  division,
}: {
  teamId: number;
  leagueId: number;
  season: number;
  accent?: string;
  /** "side": só o cartão das chances e o "Quanto falta" (coluna da direita da aba Jogos no computador). */
  variant?: "full" | "side";
  /** "Goiano" → título "CHANCES NO GOIANO". */
  leagueName?: string;
  /** Divisão do campeonato (1 = 1ª): "Ficar na 1ª divisão", "Cair para a 2ª divisão". */
  division?: number | null;
}) {
  const { t, language } = useTranslationApp();
  const navigate = useNavigate();
  // Recalcula sozinho a cada gol ou mudança de placar no campeonato (tempo real + conferência a cada 60 s com jogo rolando)
  const { data, error } = useLeaguePrognosis<Payload>(leagueId, season);
  const [howOpen, setHowOpen] = useState(false);

  const grp = useMemo(() => data?.groups?.find((g) => !g.unsupported && g.teams?.some((x) => x.id === teamId)) ?? null, [data, teamId]);
  const me = grp?.teams?.find((x) => x.id === teamId) ?? null;
  const total = grp?.teams?.length ?? 0;

  if (error) return <p className="py-10 text-center text-[16px] text-hc-muted">{t("chances.error")}</p>;
  if (!data)
    return (
      <div className="space-y-3" data-testid="chances-loading">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-28 animate-pulse rounded-card-lg bg-hc-surface" />
        ))}
      </div>
    );
  if (!data.supported || !grp || !me)
    return (
      <div className="rounded-card-lg border border-white/[.07] bg-hc-surface p-6 text-center" data-testid="chances-unsupported">
        <Info className="mx-auto mb-2 h-6 w-6 text-hc-muted" />
        <p className="text-[16px] text-hc-text-2">{t("chances.unsupported")}</p>
      </div>
    );

  // Disputa de acesso em mata-mata (ex.: Série B 2026, 3º×6º e 4º×5º): chance de subir de cada clube que está nela
  const poSeries = grp.playoff?.series ?? [];
  const poPromo = playoffPromotion(poSeries);
  const poMine = poPromo.has(teamId);
  const zones = (grp.zones ?? []).map((z) => ({ ...z, name: zoneLabel(leagueId, z, total, language), color: zoneColor(`${z.label} ${zoneLabel(leagueId, z, total, language)}`) }));
  const modePos = me.dist.indexOf(Math.max(...me.dist)) + 1;
  const cumMe = cumZoneProbs(zones, total, me.dist, me.zoneProb);
  const myLive = (grp.remaining ?? []).find((g) => g.live && (g.h === teamId || g.a === teamId));
  const liveDiff = myLive?.live ? (myLive.h === teamId ? myLive.live.gh - myLive.live.ga : myLive.live.ga - myLive.live.gh) : 0;
  const ptsNow = me.points + (myLive ? (liveDiff > 0 ? 3 : liveDiff === 0 ? 1 : 0) : 0);
  const remNow = me.remaining - (myLive ? 1 : 0);
  const myGames = (grp.remaining ?? []).filter((g) => g.h === teamId || g.a === teamId).sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());
  const few = (grp.meta?.minPlayed ?? 99) < 8;
  const pctFmt = (p: number) => pctText(p);
  const dateFmt = (iso: string) => new Date(iso).toLocaleDateString(language, { day: "2-digit", month: "short" }).replace(".", "");
  const diffLabel = (d: number) => (d >= 66 ? t("chances.hard") : d <= 33 ? t("chances.easy") : t("chances.medium"));
  const diffColor = (d: number) => (d >= 66 ? "#ef4444" : d <= 33 ? "#22c55e" : "#f59e0b");
  const strongLabel = (v: number) => (v >= 67 ? t("chances.s_strong") : v <= 33 ? t("chances.s_weak") : t("chances.s_mid"));
  const strongColor = (v: number) => (v >= 67 ? "#ef4444" : v <= 33 ? "#22c55e" : "#f59e0b");

  // Resumo em frases: subir direto · pelo menos play-off · zona neutra · cair (zonas vindas da tabela oficial)
  const topZ = zones.filter((z) => z.positions[z.positions.length - 1] !== total).sort((a, b) => a.positions[0] - b.positions[0]);
  const bottomZ = zones.find((z) => z.positions[z.positions.length - 1] === total);
  const covered = new Set(zones.flatMap((z) => z.positions));
  const neutralPos = Array.from({ length: total }, (_, i) => i + 1).filter((p) => !covered.has(p));
  const pNeutral = neutralPos.reduce((a, p) => a + (me.dist[p - 1] ?? 0), 0);
  const cum = (upTo: number) => me.dist.slice(0, upTo).reduce((a, b) => a + b, 0);
  const range = (a: number, b: number) => (a === b ? `${a}º` : `${a}º–${b}º`);
  const isRelegation = (z: { label: string; name: string }) => /relegation|rebaix|descenso/i.test(`${z.label} ${z.name}`);
  type Line = { key: string; color: string; p: number; title: string; sub: string; seg: number };
  const mySeries = poSeries.find((x) => x.betterId === teamId || x.worseId === teamId);
  const sumLines: Line[] = [
    // quem está na disputa de acesso: a chance real de subir (pelo play-off) vem primeiro
    ...(poMine && mySeries
      ? [{ key: "__po", color: "#f59e0b", p: poPromo.get(teamId) ?? 0, title: t("chances.po_summary_title"), sub: t("chances.po_summary_sub", { a: mySeries.seeds[0], b: mySeries.seeds[1] }), seg: 0 } as Line]
      : []),
    ...topZ.map((z, i): Line => {
      const first = z.positions[0];
      const last = z.positions[z.positions.length - 1];
      return i === 0
        ? { key: z.label, color: z.color, p: me.zoneProb[z.label] ?? 0, title: t("chances.sum_zone", { zone: z.name }), sub: range(first, last), seg: me.zoneProb[z.label] ?? 0 }
        : { key: z.label, color: z.color, p: cum(last), title: t("chances.sum_atleast", { zone: z.name }), sub: t("chances.sum_upto", { pos: last }), seg: me.zoneProb[z.label] ?? 0 };
    }),
    ...(neutralPos.length
      ? [{ key: "__neutral", color: "#a1a1aa", p: pNeutral, title: t("chances.sum_neutral"), sub: `${range(neutralPos[0], neutralPos[neutralPos.length - 1])} · ${t("chances.sum_neutral_sub")}`, seg: pNeutral } as Line]
      : []),
    ...(bottomZ
      ? [{ key: bottomZ.label, color: bottomZ.color, p: me.zoneProb[bottomZ.label] ?? 0, title: isRelegation(bottomZ) ? t("chances.sum_relegation") : t("chances.sum_zone", { zone: bottomZ.name }), sub: range(bottomZ.positions[0], bottomZ.positions[bottomZ.positions.length - 1]), seg: me.zoneProb[bottomZ.label] ?? 0 } as Line]
      : []),
  ];

  // Faixa do meio que a tabela oficial chama de "Relegation" mas vai do 1º até antes da zona de queda (ex.: Goiano 1º–11º):
  // é o mesmo que "ficar na divisão", que já aparece na barra verde — não repetimos com nome em inglês.
  // (playoff de rebaixamento, como o 16º da Bundesliga, é disputa de verdade e continua aparecendo)
  const isMidRelegation = (z: { label: string; name: string; positions: number[] }) =>
    isRelegation(z) && z.positions[z.positions.length - 1] !== total && !/play-?\s?offs?/i.test(`${z.label} ${z.name}`);
  // Faixa de playoffs (mata-mata do título, ex.: Goiano top 8): "Passar para os playoffs (top 8)" / "Entrar nos playoffs"
  // (a faixa começa no 1º lugar; o play-off de ACESSO da Série B começa no 3º e continua com o nome de sempre)
  const isTitlePlayoffs = (z: { label: string; name: string; positions: number[] }) => z.positions[0] === 1 && /play-?\s?offs?/i.test(`${z.label} ${z.name}`) && !/relegation|rebaix|descenso/i.test(`${z.label} ${z.name}`);

  // Pontos de corte: o que costuma ser preciso (mediana da simulação) para ser campeão, fechar cada faixa e fugir do rebaixamento
  type CutRow = { key: string; title: string; pts: number; need: ReturnType<typeof amr>; escape: boolean };
  const cutRows: CutRow[] = [];
  const pushCut = (key: string, title: string, cut: number | undefined, extra = 0, escape = false) => {
    if (cut == null) return;
    const pts = Math.ceil(cut) + extra;
    cutRows.push({ key, title, pts, need: amr(pts, ptsNow, remNow), escape });
  };
  pushCut("__champion", t("chances.cut_champion"), grp.cutMedian?.[0]);
  topZ.forEach((z) => {
    const last = z.positions[z.positions.length - 1];
    if (last > 1 && !isMidRelegation(z)) pushCut(z.label, isTitlePlayoffs(z) ? t("chances.cut_playoffs") : t("chances.cut_pos", { pos: last, zone: z.name }), grp.cutMedian?.[last - 1]);
  });
  if (bottomZ && bottomZ.positions[0] > 1) pushCut(bottomZ.label, t("chances.cut_escape"), grp.cutMedian?.[bottomZ.positions[0] - 2], 1, true);

  // Tabela provável no fim: ordem pelos pontos esperados; em cada posição, quem mais pode ficar ali
  type TableRow = { kind: "team"; pos: number; team: TeamP; color: string | null; also: { team: TeamP; p: number }[] } | { kind: "gap"; from: number; to: number };
  // posição média nas simulações (mais fiel que os pontos arredondados quando há empate técnico)
  const meanPos = (x: TeamP) => x.dist.reduce((acc, p, i) => acc + p * (i + 1), 0);
  const projectedOrder = orderByExpected(grp.teams ?? [], grp.meta?.rule, (x) => x.expPoints, meanPos);
  // Pontos mostrados: nunca um total impossível (a média, como 69,9, só ordena a tabela)
  const shownPtsList = displayTablePoints(projectedOrder.map((x) => ({ points: x.points, remaining: x.remaining, exp: x.expPoints })));
  const shownPts = new Map<number, number>(projectedOrder.map((x, i) => [x.id, shownPtsList[i]]));
  // Cartão "Pontos projetados": também um total possível; com 1 jogo só, mostramos os três resultados reais
  const projectedPts = nearestReachableTotal(me.points, me.expPoints, me.remaining);
  const lastGameOnly = me.remaining === 1 && !myLive;
  const shownPos = new Set<number>([1, ...covered]);
  const tableRows: TableRow[] = [];
  for (let p = 1; p <= total; p++) {
    if (shownPos.has(p)) {
      const team = projectedOrder[p - 1];
      if (!team) continue;
      const also = (grp.teams ?? [])
        .filter((x) => x.id !== team.id)
        .map((x) => ({ team: x, p: x.dist[p - 1] ?? 0 }))
        .filter((x) => x.p >= 0.05)
        .sort((a, b) => b.p - a.p)
        .slice(0, 2);
      tableRows.push({ kind: "team", pos: p, team, color: zones.find((z) => z.positions.includes(p))?.color ?? null, also });
    } else {
      const last = tableRows[tableRows.length - 1];
      if (last && last.kind === "gap") last.to = p;
      else tableRows.push({ kind: "gap", from: p, to: p });
    }
  }

  // Barras do mockup: cada objetivo com a sua cor (1ª faixa de cima em laranja, ficar na divisão em verde, ser campeão
  // em pêssego, cair em cinza). As faixas do meio mantêm a cor da tabela oficial.
  const barColor = (z: { label: string; name: string; color: string }) =>
    isRelegation(z) ? "var(--hc-off)" : topZ[0] && z.label === topZ[0].label ? "var(--hc-orange)" : z.color;
  const relZone = bottomZ && isRelegation(bottomZ) ? bottomZ : null;
  const relLabel = (z: { name: string }) => (division ? t("chances.fall_to", { n: division + 1 }) : z.name);
  const card = "rounded-card-lg border border-white/[.07] bg-hc-surface p-5 lg:p-7";
  const h2 = "font-display text-[26px] font-extrabold uppercase leading-tight lg:text-[30px]";
  const BarRow = ({ label, p, color, testId, extra }: { label: React.ReactNode; p: number; color: string; testId: string; extra?: React.ReactNode }) => (
    <li className="py-3" data-testid={testId}>
      <div className="mb-2.5 flex items-center justify-between gap-3">
        <span className="min-w-0 text-[17px] leading-snug lg:text-[18px]">
          {label}
          {extra}
        </span>
        <span className="flex-none font-display text-[28px] font-extrabold leading-none tabular-nums">{pctFmt(p)}</span>
      </div>
      <Bar p={p} color={color} />
    </li>
  );

  const mainCard = (
    <section className={card} data-testid="chances-main">
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 className={h2}>{leagueName ? t("chances.title_in", { league: leagueName }) : t("chances.title")}</h2>
        <button type="button" onClick={() => setHowOpen(true)} data-testid="how-btn" className="flex-none text-[16px] font-semibold text-hc-orange-text">
          {t("chances.how_btn")}
        </button>
      </div>

      {/* 3 números */}
      <div className="grid grid-cols-3 gap-2.5 lg:gap-3">
        <div className="rounded-[20px] border border-white/[.08] p-3.5 lg:p-4">
          <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t("chances.box_points")}</p>
          <p className="mt-1 font-display text-[40px] font-extrabold leading-none tabular-nums" data-testid="projected-pts">{projectedPts}</p>
          <p className="mt-1 text-[14px] text-hc-muted">{t("chances.range", { a: me.p10, b: me.p90 })}</p>
        </div>
        <div className="rounded-[20px] border border-white/[.08] p-3.5 lg:p-4">
          <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t("chances.box_pos")}</p>
          <p className="mt-1 font-display text-[40px] font-extrabold leading-none tabular-nums">{modePos}º</p>
          <p className="mt-1 text-[14px] text-hc-muted">
            {t("chances.probable")}
            {me.played > 0 ? ` · ${t("chances.now")} ${me.position}º` : ""}
          </p>
        </div>
        <div className="rounded-[20px] border border-white/[.08] p-3.5 lg:p-4">
          <p className="text-[13px] font-semibold uppercase tracking-[.08em] text-hc-muted">{t("chances.box_games")}</p>
          <p className="mt-1 font-display text-[40px] font-extrabold leading-none tabular-nums" data-testid="left-count">{remNow}</p>
          <p className="mt-1 text-[14px] text-hc-muted">
            {t("chances.remaining", { count: remNow === 0 ? 2 : remNow })}
            {myLive ? ` · ${t("chances.live_one")}` : ""}
          </p>
        </div>
      </div>
      {lastGameOnly && (
        <p className="mt-3 text-center text-[14px] font-semibold text-hc-text-2" data-testid="last-game-outcomes">
          {t("chances.last_game", { w: me.points + 3, d: me.points + 1, l: me.points })}
        </p>
      )}

      {/* Chances por objetivo (barras) */}
      <ul className="mt-4" data-testid="chances-zones">
        {zones
          .filter((z) => z.label !== bottomZ?.label && !(relZone && isMidRelegation(z)))
          .map((z) => {
            const p = cumMe[z.label] ?? 0;
            const orBetter = topZ.findIndex((x) => x.label === z.label) > 0;
            const last = z.positions[z.positions.length - 1];
            if (isTitlePlayoffs(z))
              return <BarRow key={z.label} testId="zone-row" p={p} color={barColor(z)} label={t("chances.reach_playoffs", { n: last })} />;
            return (
              <BarRow
                key={z.label}
                testId="zone-row"
                p={p}
                color={barColor(z)}
                label={
                  <>
                    {z.name}
                    {orBetter ? ` ${t("chances.or_better")}` : ""}{" "}
                    <span className="text-hc-muted" data-testid="zone-range">
                      ({orBetter ? `1º–${last}º` : `${z.positions[0]}º${z.positions.length > 1 ? `–${last}º` : ""}`})
                    </span>
                  </>
                }
              />
            );
          })}
        {relZone && (
          <BarRow
            testId="zone-stay"
            p={Math.max(0, 1 - (me.zoneProb[relZone.label] ?? 0))}
            color="var(--hc-success)"
            label={division ? t("chances.stay_in", { n: division }) : t("chances.stay")}
          />
        )}
        <BarRow testId="zone-title" p={me.title} color="var(--hc-orange-soft)" label={t("chances.first")} />
        {bottomZ && (
          <BarRow
            key={bottomZ.label}
            testId="zone-row"
            p={cumMe[bottomZ.label] ?? 0}
            color={barColor(bottomZ)}
            label={
              <>
                {isRelegation(bottomZ) ? relLabel(bottomZ) : bottomZ.name}{" "}
                <span className="text-hc-muted" data-testid="zone-range">
                  ({`${bottomZ.positions[0]}º${bottomZ.positions.length > 1 ? `–${bottomZ.positions[bottomZ.positions.length - 1]}º` : ""}`})
                </span>
              </>
            }
          />
        )}
      </ul>
    </section>
  );

  const cutsCard =
    cutRows.length > 0 ? (
      <section className={card} data-testid="chances-cuts">
        <h2 className={h2}>{t("chances.cuts_title")}</h2>
        <p className="mt-1 text-[16px] text-hc-muted">{t("chances.cuts_sub")}</p>
        <ul className="mt-2">
          {cutRows.map((r) => (
            <li key={r.key} className="flex items-center gap-3 border-b border-white/[.07] py-3.5 last:border-0" data-testid="cut-row">
              <span className="min-w-0 flex-1 leading-snug">
                <span className="block text-[17px] font-semibold">{r.title}</span>
                <span className="block text-[15px] text-hc-muted">
                  {r.need.done
                    ? r.escape
                      ? t("chances.safe_now")
                      : t("chances.reached")
                    : r.need.impossible
                      ? `${t("chances.cut_missing", { count: r.need.need })} · ${t("chances.out_of_reach", { max: 3 * remNow })}`
                      : remNow === 1
                        ? // com 1 jogo só: ou empata (1 ponto) ou precisa vencer (2 ou 3 pontos); nunca "faltam 2 pts"
                          t(r.need.need <= 1 ? "chances.need_draw" : "chances.need_win")
                        : `${t("chances.cut_missing", { count: r.need.need })}${r.need.pct != null ? ` · ${t("chances.need", { n: r.need.pct })}` : ""}`}
                </span>
              </span>
              <span className="flex-none text-right">
                <span className="font-display text-[32px] font-extrabold leading-none tabular-nums text-hc-orange-text">{r.pts}</span>
                <span className="ml-1 text-[15px] text-hc-muted">{t("chances.pts")}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>
    ) : null;

  const howDialog = (
    <Dialog open={howOpen} onOpenChange={setHowOpen}>
      <DialogContent className="max-h-[85vh] max-w-md overflow-y-auto border-white/10 bg-hc-surface text-hc-text" data-testid="how-dialog">
        <DialogHeader>
          <DialogTitle className="font-display text-[26px] font-extrabold uppercase">{t("chances.how_title")}</DialogTitle>
          <DialogDescription className="sr-only">{t("chances.how_title")}</DialogDescription>
        </DialogHeader>
        <ol className="list-decimal space-y-3 pl-5 text-[15px] leading-relaxed text-hc-text-2">
          <li>{t("chances.how_1")}</li>
          <li>{t("chances.how_2", { sims: (grp.meta?.sims ?? 0).toLocaleString(language) })}</li>
          <li>{t("chances.how_3")}</li>
          <li>{t("chances.how_4")}</li>
          <li>{t("chances.how_5")}</li>
        </ol>
        <p className="rounded-xl bg-hc-surface-2 p-3 text-[14px] font-semibold text-hc-text-2">{t("chances.how_6")}</p>
      </DialogContent>
    </Dialog>
  );

  // Coluna da direita da aba Jogos no computador (mockup): só o cartão das chances e o "Quanto falta"
  if (variant === "side")
    return (
      <div className="space-y-5" data-testid="chances-side">
        {mainCard}
        {cutsCard}
        {howDialog}
      </div>
    );

  const h3 = "mb-3 font-display text-[22px] font-extrabold uppercase lg:text-[24px]";
  return (
    <div className="space-y-5" data-testid="chances">
      {few && (
        <div className="flex gap-3 rounded-card border border-white/[.07] bg-hc-surface p-4 text-[16px] leading-snug text-hc-text-2" data-testid="chances-few">
          <Info className="mt-0.5 h-5 w-5 flex-none text-hc-orange-text" aria-hidden /> {t("chances.few")}
        </div>
      )}

      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        {mainCard}
        <div className="space-y-5">
          {poMine && <PlayoffSection series={poSeries} teams={(grp.teams ?? []) as any} teamId={teamId} accent={accent} />}
          {cutsCard}
          {isNeutral(me.zoneProb, me.title) && (
            <div className="flex gap-3 rounded-card border border-white/[.07] bg-hc-surface p-4 text-[15px] text-hc-text-2" data-testid="chances-neutral-note">
              <Info className="mt-0.5 h-5 w-5 flex-none text-hc-muted" aria-hidden /> {t("chances.neutral_note")}
            </div>
          )}
        </div>
      </div>

      <div className="space-y-5 lg:grid lg:grid-cols-2 lg:items-start lg:gap-6 lg:space-y-0">
        {/* Resumo em frases */}
        <section className={card} data-testid="chances-summary">
          <h3 className={h3}>{t("chances.sum_title", { club: me.name })}</h3>
          <div className="mb-4 flex h-3 overflow-hidden rounded-full bg-hc-surface-3" aria-hidden data-testid="sum-bar">
            {sumLines.map((l) => (
              <div key={l.key} style={{ width: `${l.seg * 100}%`, background: l.color }} />
            ))}
          </div>
          <ul className="space-y-3">
            {sumLines.map((l) => (
              <li key={l.key} className="flex items-center gap-3" data-testid="sum-line">
                <span className="w-[4.75rem] flex-none text-right font-display text-[28px] font-extrabold tabular-nums leading-none" style={{ color: l.color }}>{pctFmt(l.p)}</span>
                <span className="min-w-0 flex-1 leading-snug">
                  <span className="block text-[16px] font-semibold">{l.title}</span>
                  <span className="block text-[14px] text-hc-muted">{l.sub}</span>
                </span>
              </li>
            ))}
          </ul>
        </section>

        {/* Onde vai terminar */}
        <section className={card} data-testid="chances-dist">
          <h3 className={cn(h3, "flex items-center gap-2")}>
            <TrendingUp className="h-5 w-5 text-hc-orange-text" aria-hidden /> {t("chances.where")}
          </h3>
          <div className="flex h-32 items-end gap-[3px] rounded-card bg-hc-surface-2 px-3 pb-3 pt-4">
            {me.dist.map((p, i) => {
              const z = zones.find((x) => x.positions.includes(i + 1));
              const maxP = Math.max(...me.dist, 0.01);
              return (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end" title={`${i + 1}º: ${pctFmt(p)}`}>
                  <div className="w-full rounded-t" style={{ height: `${(p / maxP) * 100}%`, minHeight: p > 0 ? 2 : 0, background: z ? barColor(z) : "rgba(255,255,255,0.35)", opacity: i + 1 === me.position ? 1 : 0.85 }} />
                </div>
              );
            })}
          </div>
          <div className="mt-1.5 flex justify-between text-[13px] text-hc-muted">
            <span>1º</span>
            <span>{total}º</span>
          </div>
        </section>
      </div>

      {/* Tabela provável no fim do campeonato */}
      {tableRows.length > 0 && (
        <section className={card} data-testid="chances-table">
          <h3 className={cn(h3, "mb-1")}>{t("chances.table_title")}</h3>
          <p className="mb-3 text-[15px] text-hc-muted">{t("chances.table_sub")}</p>
          <ul className="space-y-1.5">
            {tableRows.map((r) =>
              r.kind === "gap" ? (
                <li key={`gap-${r.from}`} className="rounded-card border border-dashed border-white/10 px-3 py-2.5 text-center text-[14px] font-semibold text-hc-muted" data-testid="table-gap">
                  {t("chances.table_neutral", { a: r.from, b: r.to })}
                </li>
              ) : (
                <li key={r.pos} data-testid="table-row">
                  <button
                    onClick={() => navigate(`/clube/${r.team.id}?liga=${leagueId}&temp=${season}&aba=chances`)}
                    className={cn("hc-press flex min-h-[56px] w-full items-center gap-2.5 rounded-card border py-2 pr-3 text-left", r.team.id === teamId ? "border-hc-orange bg-[var(--hc-orange-bg)]" : "border-white/[.07] bg-hc-surface-2")}
                  >
                    <span className="h-10 w-1 flex-none rounded-r" style={{ background: r.color ?? "transparent" }} />
                    <span className="w-6 text-center text-[14px] font-bold text-hc-text-2">{r.pos}</span>
                    <ClubLogo src={r.team.logo || undefined} alt={r.team.name} clubName={r.team.name} size="xs" className="h-6 w-6 shrink-0" />
                    <span className="min-w-0 flex-1 leading-tight">
                      <span className="block truncate text-[15px] font-semibold">{clubDisplayName(r.team.name)}</span>
                      {r.also.length > 0 && (
                        <span className="block truncate text-[13px] text-hc-muted" data-testid="table-also">
                          {t("chances.table_also")} {r.also.map((a) => `${clubDisplayName(a.team.name)} ${pctFmt(a.p)}`).join(" · ")}
                        </span>
                      )}
                    </span>
                    <span className="flex-none text-right leading-tight">
                      <span className="block text-[16px] font-bold tabular-nums" data-testid="table-pts">{shownPts.get(r.team.id)}</span>
                      <span className="block text-[12px] text-hc-muted">{pctFmt(r.team.dist[r.pos - 1] ?? 0)}</span>
                    </span>
                  </button>
                </li>
              ),
            )}
          </ul>
          <p className="mt-2 text-[13px] text-hc-muted">{t("chances.table_legend")}</p>
          <p className="mt-0.5 text-[13px] text-hc-muted" data-testid="table-tiebreak">{t(grp.meta?.rule === "br" ? "chances.tiebreak_br" : grp.meta?.rule === "gd" ? "chances.tiebreak_gd" : "chances.tiebreak_official")}</p>
        </section>
      )}

      {/* Jogos que faltam */}
      {myGames.length > 0 && (
        <section className={card} data-testid="chances-games">
          <h3 className={cn(h3, "mb-1")}>{t("chances.next_games")}</h3>
          <p className="mb-3 text-[15px] text-hc-muted" data-testid="chances-homeaway">
            {t("chances.ha_left", { h: me.homeLeft ?? myGames.filter((g) => g.h === teamId).length, a: me.awayLeft ?? myGames.filter((g) => g.a === teamId).length })}
            {me.homePpg != null && me.awayPpg != null ? ` · ${t("chances.ha_record", { h: me.homePpg.toFixed(2), a: me.awayPpg.toFixed(2) })}` : ""}
          </p>
          <ul className="space-y-2">
            {myGames.map((g) => {
              const home = g.h === teamId;
              const opp = home ? { n: g.an, l: g.al, id: g.a } : { n: g.hn, l: g.hl, id: g.h };
              const w = home ? g.pH : g.pA;
              const l = home ? g.pA : g.pH;
              const oppTeam = grp.teams?.find((x) => x.id === opp.id);
              return (
                <li key={g.id} className="rounded-card border border-white/[.07] bg-hc-surface-2 p-3.5" data-testid="chance-game">
                  <div className="flex items-center gap-2.5">
                    <ClubLogo src={opp.l || undefined} alt={opp.n} clubName={opp.n} size="xs" className="h-6 w-6 shrink-0" />
                    <span className="min-w-0 flex-1 truncate text-[15px] font-semibold">
                      {home ? t("chances.vs") : t("chances.at")} {clubDisplayName(opp.n)}
                    </span>
                    {g.live ? (
                      <span className="text-[14px] font-bold tabular-nums text-red-500">{home ? `${g.live.gh}-${g.live.ga}` : `${g.live.ga}-${g.live.gh}`}</span>
                    ) : (
                      <span className="text-[14px] text-hc-muted">{dateFmt(g.date)}</span>
                    )}
                    <span className={cn("rounded-full px-2.5 py-0.5 text-[13px] font-semibold", home ? "bg-[var(--hc-success-bg)] text-[var(--hc-success-text)]" : "bg-hc-surface-3 text-white")} data-testid="chance-venue">
                      {home ? t("clube.home") : t("clube.away")}
                    </span>
                    {(() => {
                      const sv = home ? g.sa : g.sh;
                      return sv == null ? null : (
                        <span className="rounded-full px-2 py-0.5 text-[12px] font-bold text-black" style={{ background: strongColor(sv) }} data-testid="opp-strength">
                          {strongLabel(sv)}
                          {oppTeam ? ` · ${oppTeam.position}º` : ""}
                        </span>
                      );
                    })()}
                  </div>
                  <div className="mt-2.5 flex h-2 overflow-hidden rounded-full bg-hc-surface-3" aria-label={`${t("chances.win")} ${pctFmt(w)}, ${t("chances.draw")} ${pctFmt(g.pD)}, ${t("chances.lose")} ${pctFmt(l)}`}>
                    <div style={{ width: `${w * 100}%`, background: "#22c55e" }} />
                    <div style={{ width: `${g.pD * 100}%`, background: "#a1a1aa" }} />
                    <div style={{ width: `${l * 100}%`, background: "#ef4444" }} />
                  </div>
                  <div className="mt-1.5 flex justify-between text-[13px] text-hc-muted">
                    <span>{t("chances.win")} {pctFmt(w)}</span>
                    <span>{t("chances.draw")} {pctFmt(g.pD)}</span>
                    <span>{t("chances.lose")} {pctFmt(l)}</span>
                  </div>
                </li>
              );
            })}
          </ul>
          <p className="mt-3 text-[15px] text-hc-muted" data-testid="chances-sos">
            {t("chances.schedule")}: <b style={{ color: diffColor(me.difficulty) }}>{diffLabel(me.difficulty)}</b>
          </p>
        </section>
      )}

      {/* Todos os clubes */}
      <section className={card} data-testid="chances-all">
        <h3 className={h3}>{t("chances.all")}</h3>
        {(() => {
          // Colunas: faixas de cima (acesso direto e play-off OU MELHOR), neutro e rebaixamento. Em ligas com muitas faixas: a primeira e a última de cima.
          type Col = { key: string; label: string; title: string; color: string; val: (tm: TeamP) => number };
          const topCols = topZ.length > 2 ? [topZ[0], topZ[topZ.length - 1]] : topZ;
          const cols: Col[] = [
            ...topCols.map((z) => ({
              key: z.label,
              label: zoneShort(z.name),
              title: topZ.indexOf(z) > 0 ? `${z.name} (${t("chances.or_better")})` : z.name,
              color: z.color,
              // ACESSO de quem disputa o play-off = chance de subir pelo mata-mata (e não 0% de "acesso direto")
              val: (tm: TeamP) => (topZ.indexOf(z) === 0 && poPromo.has(tm.id) ? (poPromo.get(tm.id) as number) : cumZoneProbs(zones, total, tm.dist, tm.zoneProb)[z.label] ?? 0),
            })),
            ...(neutralPos.length
              ? [{ key: "__neutral", label: t("chances.neutral"), title: t("chances.sum_neutral"), color: "#a1a1aa", val: (tm: TeamP) => neutralPos.reduce((acc, p) => acc + (tm.dist[p - 1] ?? 0), 0) } as Col]
              : []),
            ...(bottomZ
              ? [{ key: bottomZ.label, label: zoneShort(bottomZ.name), title: bottomZ.name, color: bottomZ.color, val: (tm: TeamP) => tm.zoneProb[bottomZ.label] ?? 0 } as Col]
              : []),
          ];
          const colsWidth = cols.length * 44 + Math.max(0, cols.length - 1) * 4; // cada coluna 44 px, 4 px entre elas
          return (
            <>
              <div className="mb-1.5 flex items-center gap-2 px-[calc(0.75rem+1px)] text-[11px] font-bold uppercase tracking-wide text-hc-muted" data-testid="all-head">
                <span className="w-6" />
                <span className="w-6" />
                <span className="min-w-0 flex-1" />
                <span className="w-8 text-right">{t("chances.col_pts")}</span>
                <span className="flex shrink-0 gap-1" style={{ width: colsWidth }}>
                  {cols.map((c) => (
                    <span key={c.key} className="w-11 text-right" style={{ color: c.color }} title={c.title} data-testid="all-col">
                      {c.label}
                    </span>
                  ))}
                </span>
              </div>
              <ul className="space-y-1.5">
                {[...(grp.teams ?? [])]
                  .sort((x, y) => x.position - y.position)
                  .map((tm) => (
                    <li key={tm.id}>
                      <button
                        onClick={() => navigate(`/clube/${tm.id}?liga=${leagueId}&temp=${season}&aba=chances`)}
                        className={cn("hc-press flex min-h-[52px] w-full items-center gap-2 rounded-card border px-3 py-2 text-left", tm.id === teamId ? "border-hc-orange bg-[var(--hc-orange-bg)]" : "border-white/[.07] bg-hc-surface-2")}
                      >
                        <span className="w-6 text-center text-[14px] font-bold text-hc-muted">{tm.position}</span>
                        <ClubLogo src={tm.logo || undefined} alt={tm.name} clubName={tm.name} size="xs" className="h-6 w-6 shrink-0" />
                        <span className="min-w-0 flex-1 line-clamp-2 break-words text-[14px] font-semibold leading-tight" data-testid="all-name">{clubDisplayName(tm.name)}</span>
                        <span className="w-8 text-right text-[14px] tabular-nums text-hc-muted">{tm.points}</span>
                        <span className="flex shrink-0 gap-1" style={{ width: colsWidth }}>
                          {isNeutral(tm.zoneProb, tm.title) ? (
                            <span className="w-full rounded-full bg-hc-surface-3 px-2 py-1 text-center text-[11px] font-bold uppercase tracking-wider text-hc-muted" data-testid="all-neutral">{t("chances.neutral")}</span>
                          ) : (
                            cols.map((c) => {
                              const p = c.val(tm);
                              return (
                                <span key={c.key} className="w-11 text-right text-[13px] font-bold tabular-nums" style={{ color: p >= 0.005 ? c.color : "rgba(255,255,255,0.28)" }} data-testid="all-cell">
                                  {pctFmt(p)}
                                </span>
                              );
                            })
                          )}
                        </span>
                      </button>
                    </li>
                  ))}
              </ul>
            </>
          );
        })()}
        <p className="mt-2 text-[13px] text-hc-muted">{t("chances.legend")}</p>
        {poSeries.length > 0 && <p className="mt-0.5 text-[13px] text-hc-muted" data-testid="po-legend">{t("chances.po_legend")}</p>}
      </section>

      <div className="rounded-card border border-white/[.07] bg-hc-surface p-4" data-testid="chances-method">
        <p className="text-[14px] leading-relaxed text-hc-muted">{t("chances.method", { sims: (grp.meta?.sims ?? 0).toLocaleString(language) })}</p>
        <button type="button" onClick={() => setHowOpen(true)} className="mt-3 flex h-11 items-center gap-2 rounded-full bg-hc-surface-2 px-4 text-[15px] font-semibold text-hc-text">
          <HelpCircle className="h-4 w-4" aria-hidden /> {t("chances.how_btn")}
        </button>
      </div>

      {howDialog}
    </div>
  );
}
