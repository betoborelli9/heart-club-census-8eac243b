/**
 * [CAMINHO]: src/lib/vote-visibility.ts
 * [MÓDULO]: Quando o site do torcedor pode mostrar a QUANTIDADE de votos.
 * Regra do Beto (visual novo): até o censo passar de 10.000 votos no total, o torcedor vê só porcentagem e posição ("6º no
 * Brasil", "21%") — número pequeno desanima. Liga sozinho ao passar do limite (função do banco censo_mostra_numeros, que só
 * responde sim/não). Admin e o e-mail master veem tudo sempre.
 */
import { isMasterEmail } from "@/lib/master";

export const VOTE_NUMBERS_FROM = 10_000;

const STAFF_ROLES = new Set(["admin", "master", "master_admin", "super_admin"]);

/** Admin / Master: sempre veem os números reais. */
export function isStaffViewer(email?: string | null, role?: string | null): boolean {
  return isMasterEmail(email) || (!!role && STAFF_ROLES.has(role.toLowerCase()));
}

/** Decide se os números de votos aparecem para quem está olhando. `censusOver` vem do banco (true = passou de 10.000). */
export function shouldShowVoteNumbers(opts: { censusOver: boolean | null | undefined; email?: string | null; role?: string | null }): boolean {
  if (isStaffViewer(opts.email, opts.role)) return true;
  return opts.censusOver === true;
}

/** "21%", "<1%" ou null (sem como calcular). Mesma regra de arredondamento do ranking. */
export function percentText(part: number, total: number | null | undefined): string | null {
  if (!total || total <= 0 || !(part > 0)) return null;
  const p = (part / total) * 100;
  return p < 1 ? "<1%" : `${Math.round(p)}%`;
}

/** Posição em texto curto: 1 → "1º", 6 → "6º". */
export function ordinalPt(n: number): string {
  return `${Math.max(1, Math.floor(n))}º`;
}
