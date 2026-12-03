/**
 * [CAMINHO]: src/lib/win-chances.ts
 * [MÓDULO]: "Chance de vitória" do próximo jogo (visual novo). Estimativa simples do Heart Club (Poisson) a partir dos gols da
 * temporada de cada time NA MESMA competição: ataque do time × defesa do adversário, com um pequeno peso para quem joga em casa.
 * Honestidade: com poucos jogos (menos de 3 de cada lado) NÃO inventa número — devolve null e a tela esconde o bloco.
 */
export type TeamGoals = { played: number; goalsFor: number; goalsAgainst: number };
export type WinChances = { home: number; draw: number; away: number };

const HOME_EDGE = 1.15;
const MIN_PLAYED = 3;
const MAX_GOALS = 10;

function poissonPmf(lambda: number): number[] {
  const out: number[] = [];
  let p = Math.exp(-lambda);
  out.push(p);
  for (let k = 1; k <= MAX_GOALS; k++) {
    p = (p * lambda) / k;
    out.push(p);
  }
  return out;
}

/** Arredonda para inteiros que somam exatamente 100 (maior resto). */
function roundTo100(raw: number[]): number[] {
  const total = raw.reduce((a, b) => a + b, 0) || 1;
  const scaled = raw.map((v) => (v / total) * 100);
  const floors = scaled.map(Math.floor);
  let left = 100 - floors.reduce((a, b) => a + b, 0);
  const order = scaled.map((v, i) => ({ i, r: v - Math.floor(v) })).sort((a, b) => b.r - a.r);
  for (const o of order) {
    if (left <= 0) break;
    floors[o.i] += 1;
    left -= 1;
  }
  return floors;
}

export function winChances(home: TeamGoals | null | undefined, away: TeamGoals | null | undefined): WinChances | null {
  if (!home || !away) return null;
  if (!(home.played >= MIN_PLAYED) || !(away.played >= MIN_PLAYED)) return null;
  const attH = home.goalsFor / home.played;
  const defH = home.goalsAgainst / home.played;
  const attA = away.goalsFor / away.played;
  const defA = away.goalsAgainst / away.played;
  const league = (attH + defH + attA + defA) / 4;
  if (!(league > 0)) return null;
  const lamH = Math.max(0.15, (attH * defA) / league) * HOME_EDGE;
  const lamA = Math.max(0.15, (attA * defH) / league) / HOME_EDGE;
  const ph = poissonPmf(lamH);
  const pa = poissonPmf(lamA);
  let h = 0;
  let d = 0;
  let a = 0;
  for (let i = 0; i <= MAX_GOALS; i++) {
    for (let j = 0; j <= MAX_GOALS; j++) {
      const p = ph[i] * pa[j];
      if (i > j) h += p;
      else if (i === j) d += p;
      else a += p;
    }
  }
  const [H, D, A] = roundTo100([h, d, a]);
  return { home: H, draw: D, away: A };
}

/** Temporada do ano: no hemisfério norte (jogo de ago–dez) vale o ano; de jan–jul, o ano anterior. Para o Brasil o ano do jogo. */
export function seasonGuesses(dateIso: string): number[] {
  const d = new Date(dateIso);
  const y = d.getUTCFullYear();
  const m = d.getUTCMonth() + 1;
  const euro = m >= 8 ? y : y - 1;
  return euro === y ? [y, y - 1] : [y, euro];
}
