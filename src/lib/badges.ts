/**
 * badges.ts — Sistema de selos do embaixador.
 */
export type BadgeTier = "bronze" | "prata" | "ouro" | "lenda";

export const BADGES: Record<BadgeTier, { label: string; min: number; emoji: string; color: string }> = {
  bronze: { label: "Bronze", min: 10, emoji: "🥉", color: "#cd7f32" },
  prata: { label: "Prata", min: 50, emoji: "🥈", color: "#c0c0c0" },
  ouro: { label: "Ouro", min: 100, emoji: "🥇", color: "#ffd700" },
  lenda: { label: "Lenda", min: 500, emoji: "🏆", color: "#ff6200" },
};

export function getBadge(referrals: number): { tier: BadgeTier | null; next?: BadgeTier; toNext?: number; data?: typeof BADGES[BadgeTier] } {
  let tier: BadgeTier | null = null;
  const order: BadgeTier[] = ["bronze", "prata", "ouro", "lenda"];
  for (const t of order) if (referrals >= BADGES[t].min) tier = t;
  const idx = tier ? order.indexOf(tier) : -1;
  const next = order[idx + 1];
  return {
    tier,
    next,
    toNext: next ? BADGES[next].min - referrals : undefined,
    data: tier ? BADGES[tier] : undefined,
  };
}

/**
 * Nível do embaixador para a tela nova (uma fonte só, bug #12): abaixo de Bronze é "Recruta".
 * `n` = indicados com voto confirmado (a mesma conta da disputa pelo posto).
 * `track` = 4 degraus mostrados na trilha; depois do Ouro a trilha anda e mostra a Lenda.
 */
export type LevelStep = { key: BadgeTier | "recruta"; label: string; min: number };
export const LEVEL_STEPS: LevelStep[] = [
  { key: "recruta", label: "Recruta", min: 0 },
  ...(["bronze", "prata", "ouro", "lenda"] as BadgeTier[]).map((k) => ({ key: k, label: BADGES[k].label, min: BADGES[k].min })),
];

export function ambassadorLevel(n: number): {
  current: LevelStep;
  next: LevelStep | null;
  toNext: number;
  /** 0–100: quanto do caminho até o próximo nível já foi feito (contado do zero, como "3 de 10 indicações") */
  progress: number;
  track: LevelStep[];
} {
  const count = Math.max(0, Math.floor(n || 0));
  let idx = 0;
  LEVEL_STEPS.forEach((s, i) => {
    if (count >= s.min) idx = i;
  });
  const current = LEVEL_STEPS[idx];
  const next = LEVEL_STEPS[idx + 1] ?? null;
  const progress = next ? Math.min(100, (count / next.min) * 100) : 100;
  const start = Math.max(0, Math.min(idx - 2, LEVEL_STEPS.length - 4));
  return { current, next, toNext: next ? next.min - count : 0, progress, track: LEVEL_STEPS.slice(start, start + 4) };
}
