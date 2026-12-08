/**
 * [CAMINHO]: src/lib/table-view.ts
 * [MÓDULO]: Regras da aba "Tabela" da Página do clube (roteiro visual-novo/tabela): o que mostrar de cada campeonato
 * (tabela, grupo ou mata-mata) e as faixas coloridas. Campeonato com regra escrita em data/leagueRules.ts usa a regra;
 * qualquer outro campeonato do mundo monta as faixas a partir da descrição que a API dá a cada posição (as mesmas faixas
 * que o league-prognosis devolve). Só contas: nada aqui busca dados.
 */
import { getLeagueRules } from "@/data/leagueRules";
import { zoneLabel } from "@/components/clube/ClubChances";
import { competitionPhase } from "@/lib/competition-phase";
import { leagueTitle } from "@/components/inicio/TabelaCard";

export type StandingRow = {
  position: number;
  name: string;
  logo?: string | null;
  teamId?: number;
  points: number;
  played?: number;
  win?: number;
  draw?: number;
  lose?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  goalsDiff?: number;
  group?: string | null;
  isLive?: boolean;
};

export type TableMatch = {
  id: number;
  date: string;
  status?: string;
  elapsed?: number | null;
  venue?: string | null;
  league: { id: number; name: string; logo?: string; round?: string };
  home: { id: number; name: string; logo: string };
  away: { id: number; name: string; logo: string };
  goals: { home: number | null; away: number | null };
};

export type TableCompetition = {
  leagueId: number;
  leagueName: string;
  leagueLogo?: string | null;
  leagueType?: string | null;
  country?: string | null;
  season: number;
  standings: StandingRow[];
  nextMatch: TableMatch | null;
  liveMatch: TableMatch | null;
};

export type ZoneKind = "lib" | "libpre" | "ucl" | "uclpre" | "uel" | "uecl" | "sul" | "access" | "playoff" | "relplayoff" | "relegation" | "neutral" | "other";

export type TableZone = { key: string; kind: ZoneKind; name: string; legend: string; color: string | null; positions: number[] };

/** Cores do roteiro. Nenhuma faixa é verde. */
export const ZONE_COLORS: Record<ZoneKind, string | null> = {
  lib: "#818CF8",
  ucl: "#818CF8",
  other: "#818CF8",
  libpre: "#3B82F6",
  uclpre: "#3B82F6",
  sul: "#38BDF8",
  uel: "#38BDF8",
  uecl: "#38BDF8",
  access: "#FF6B00",
  playoff: "#FF9147",
  relplayoff: "#FF9147",
  relegation: "#EF4444",
  neutral: null,
};

const strip = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Que tipo de faixa é, pelo texto (descrição da API em inglês ou legenda das nossas regras em português). */
export function zoneKind(text: string): ZoneKind {
  const s = strip(text);
  const playoff = /play[- ]?offs?/.test(s);
  if (/relegat|rebaix|descenso/.test(s)) return playoff ? "relplayoff" : "relegation";
  if (/libertadores/.test(s)) return /qualif|\bpre\b/.test(s) ? "libpre" : "lib";
  if (/\bchampions\b|\bucl\b/.test(s)) return playoff || /qualif|\bpre\b/.test(s) ? "uclpre" : "ucl";
  if (/sudamericana|sul[- ]?americana/.test(s)) return "sul";
  if (/conference/.test(s)) return "uecl";
  if (/europa/.test(s)) return "uel";
  if (playoff || /championship round|final(s| round| series)|quarter|semi/.test(s)) return "playoff";
  if (/promo|acesso|ascenso/.test(s)) return "access";
  return "other";
}

/**
 * Faixas da tabela, da 1ª à última posição. `apiZones` = faixas do league-prognosis (descrição da própria tabela oficial).
 * Posições sem faixa viram "Zona neutra" (só o subtítulo cinza). Sem nenhuma faixa conhecida, devolve lista vazia.
 */
export function tableZones(
  leagueId: number,
  total: number,
  apiZones: { label: string; positions: number[] }[] | null | undefined,
  lang: string,
  neutralName: string,
): TableZone[] {
  if (total <= 0) return [];
  const positions = Array.from({ length: total }, (_, i) => i + 1);
  const rules = getLeagueRules(leagueId);
  const zones: TableZone[] = [];

  if (rules) {
    for (const p of positions) {
      const z = rules.zones.find((x) => x.match(p, total));
      if (!z) continue;
      const found = zones.find((x) => x.key === z.key);
      if (found) {
        found.positions.push(p);
        continue;
      }
      const kind: ZoneKind = z.neutral ? "neutral" : zoneKind(`${z.legend} ${z.header ?? ""}`);
      zones.push({ key: z.key, kind, name: z.neutral ? neutralName : (z.tableName ?? z.header ?? z.legend), legend: z.legend, color: ZONE_COLORS[kind], positions: [p] });
    }
    return zones;
  }

  for (const z of apiZones ?? []) {
    const inside = z.positions.filter((p) => p >= 1 && p <= total);
    if (!inside.length) continue;
    const kind = zoneKind(z.label);
    // a API escreve "(Group Stage: )": tira o ":" que sobra depois de traduzir
    const name = zoneLabel(leagueId, z, total, lang).replace(/:\s*\)/g, ")").replace(/\(\s*\)/g, "").trim();
    zones.push({ key: z.label, kind, name, legend: name, color: ZONE_COLORS[kind], positions: [...inside].sort((a, b) => a - b) });
  }
  if (!zones.length) return [];

  const covered = new Set(zones.flatMap((z) => z.positions));
  const free = positions.filter((p) => !covered.has(p));
  if (free.length) zones.push({ key: "__neutral", kind: "neutral", name: neutralName, legend: neutralName, color: null, positions: free });
  return zones.sort((a, b) => a.positions[0] - b.positions[0]);
}

export type CompetitionView = {
  /** Mata-mata: não existe tabela, só a fase e o confronto. */
  knockout: boolean;
  /** Ainda não há classificação para mostrar (a tabela não foi publicada): só a rodada e o próximo jogo. */
  pending: boolean;
  /** Nome do grupo do clube, quando a competição é em grupos. */
  group: string | null;
  rows: StandingRow[];
  /** Ninguém jogou ainda: ordem alfabética e sem faixas. */
  notStarted: boolean;
  focus: TableMatch | null;
  live: boolean;
};

/** O que mostrar de uma competição para este clube (mesma regra do painel antigo de competições). */
export function competitionView(c: TableCompetition, teamId: number): CompetitionView {
  const focus = c.liveMatch || c.nextMatch;
  const phase = competitionPhase(focus?.league?.round);
  const all = c.standings || [];
  const hasGroups = all.some((r) => !!r.group);
  const cupLike = c.leagueType ? c.leagueType.toLowerCase() === "cup" : hasGroups;
  // Sem tabela nenhuma, fase eliminatória é mata-mata; copa sem tabela e com nome de fase desconhecido também.
  const noTable = all.length === 0;
  const isCup = c.leagueType?.toLowerCase() === "cup";
  const knockout = (phase === "knockout" && (cupLike || hasGroups || noTable)) || (noTable && isCup && phase === "unknown");
  // Em grupos: só o grupo do clube, nunca todos os grupos misturados
  const mine = all.find((r) => r.teamId === teamId);
  const group = !knockout && hasGroups ? (mine?.group ?? null) : null;
  let rows = knockout ? [] : hasGroups ? (group ? all.filter((r) => r.group === group) : []) : all;
  const notStarted = rows.length > 0 && rows.every((r) => (r.points ?? 0) === 0 && (r.played ?? 0) === 0);
  rows = notStarted
    ? [...rows].sort((a, b) => a.name.localeCompare(b.name, "pt-BR", { sensitivity: "base" })).map((r, i) => ({ ...r, position: i + 1 }))
    : [...rows].sort((a, b) => a.position - b.position);
  return { knockout, pending: !knockout && rows.length === 0, group, rows, notStarted, focus, live: !!c.liveMatch || rows.some((r) => r.isLive) };
}

/** "Serie B" do Brasil → "Série B"; "Goiano - 1" → "Goiano". Em outros países o nome fica como é. */
export function competitionName(c: { leagueName: string; country?: string | null }): string {
  const name = leagueTitle(c.leagueName || "");
  return c.country === "Brazil" ? name.replace(/\bSerie\b/g, "Série") : name;
}

/** Fundo claro da linha do clube, na cor principal dele (opaco, porque a coluna do nome fica parada na rolagem). */
export function highlightBg(primary: string | null | undefined, base = "#151517", amount = 0.2): string {
  const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  const ok = (hex: string | null | undefined): hex is string => !!hex && /^#[0-9a-fA-F]{6}$/.test(hex);
  let color = ok(primary) ? primary : "#FFFFFF";
  const [r, g, b] = rgb(color);
  // cor quase preta sumiria no fundo escuro: usa um cinza claro
  if (0.299 * r + 0.587 * g + 0.114 * b < 40) color = "#8E8E95";
  const from = rgb(base);
  return `#${rgb(color)
    .map((v, i) => Math.round(from[i] + (v - from[i]) * amount).toString(16).padStart(2, "0"))
    .join("")}`;
}

/** Coluna de chance. As de cima são "ou melhor" (somam as de cima); "drop" é só a zona de queda. */
export type ChanceColumn = {
  key: string;
  type: "title" | "up" | "drop";
  /** Família da faixa: access, playoff, lib, ucl, uel, uecl, sul, other (title e drop repetem o tipo). */
  family: string;
  /** Nome da faixa (campeonatos fora das famílias conhecidas usam este). */
  name: string;
  color: string;
  positions: number[];
};

const FAMILY: Partial<Record<ZoneKind, string>> = { lib: "lib", libpre: "lib", ucl: "ucl", uclpre: "ucl", uel: "uel", uecl: "uecl", sul: "sul", access: "access", playoff: "playoff", other: "other" };

/**
 * Colunas de chance de cada campeonato, a partir das faixas da própria tabela:
 * Série B = ACESSO · PO+ · CAI; Série A = TÍTULO · LIB+ · SUL+ · CAI; nos outros, as faixas de cima e a queda.
 */
export function chanceColumns(zones: TableZone[], total: number): ChanceColumn[] {
  const columns: ChanceColumn[] = [];
  const ups = zones.filter((z) => FAMILY[z.kind] && !z.positions.includes(total)).sort((a, b) => a.positions[0] - b.positions[0]);

  // Pré e fase de grupos da mesma copa contam juntas ("LIB+ = Libertadores, grupos ou pré")
  const merged: { family: string; zone: TableZone; last: number }[] = [];
  for (const z of ups) {
    const family = FAMILY[z.kind]!;
    const last = z.positions[z.positions.length - 1];
    const prev = merged[merged.length - 1];
    if (prev && prev.family === family && family !== "other") prev.last = Math.max(prev.last, last);
    else merged.push({ family, zone: z, last });
  }

  // Quando a faixa de cima é uma copa continental, o 1º lugar é o campeão: ganha a coluna TÍTULO
  const first = merged[0];
  if (first && (first.family === "lib" || first.family === "ucl") && first.zone.positions[0] === 1)
    columns.push({ key: "title", type: "title", family: "title", name: "", color: "#F5F5F5", positions: [1] });

  let reach = columns.length ? 1 : 0;
  for (const m of merged) {
    if (m.last <= reach) continue;
    reach = m.last;
    columns.push({
      key: m.zone.key,
      type: "up",
      family: m.family,
      name: m.zone.name,
      color: m.zone.color!,
      positions: Array.from({ length: m.last }, (_, i) => i + 1),
    });
  }

  const drop = zones.find((z) => z.kind === "relegation" && z.positions.includes(total));
  if (drop) columns.push({ key: "drop", type: "drop", family: "drop", name: drop.name, color: ZONE_COLORS.relegation!, positions: drop.positions });
  return columns;
}

/**
 * Chance de um clube numa coluna (0 a 1), pela distribuição de posição final do league-prognosis.
 * `promotion`: quem já está no play-off de acesso leva, na coluna ACESSO, a chance real de subir pelo mata-mata.
 */
export function chanceValue(column: ChanceColumn, dist: number[] | null | undefined, promotion?: number): number {
  if (column.type === "up" && column.family === "access" && promotion != null) return promotion;
  if (!dist) return 0;
  return Math.min(1, column.positions.reduce((a, p) => a + (dist[p - 1] ?? 0), 0));
}

/** Célula da tabela: menos de 1% vira "–"; o que arredondaria para 100% vira ">99%". */
export function chanceCell(p: number): string {
  const v = p * 100;
  if (v < 1) return "–";
  if (v >= 99.5) return ">99%";
  return `${Math.round(v)}%`;
}

/** Os três cartões do clube: a faixa de cima, a do meio que mais importa para a posição dele e o rebaixamento. */
export function chanceCards(columns: ChanceColumn[], position: number): ChanceColumn[] {
  const ups = columns.filter((c) => c.type !== "drop");
  const [top, ...rest] = ups;
  const middle = rest.find((c) => c.positions.length >= position) ?? rest[rest.length - 1];
  const drop = columns.find((c) => c.type === "drop");
  return [top, middle, drop].filter((c): c is ChanceColumn => !!c);
}
