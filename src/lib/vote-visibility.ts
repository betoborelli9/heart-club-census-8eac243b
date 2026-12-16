/**
 * [CAMINHO]: src/lib/vote-visibility.ts
 * [MÓDULO]: Quando o site do torcedor pode mostrar a QUANTIDADE de votos.
 * Regra do Beto: desde 11/12/2026 o censo é aberto — o torcedor vê a QUANTIDADE de votos e, discreta embaixo, a porcentagem.
 * Quem decide é a função do banco censo_mostra_numeros (hoje responde sempre sim; antes só ligava ao passar de 10.000 votos).
 * Admin e o e-mail master veem tudo sempre.
 */
import { isMasterEmail } from "@/lib/master";

export const VOTE_NUMBERS_FROM = 10_000;

const STAFF_ROLES = new Set(["admin", "gestor", "master", "master_admin", "super_admin"]);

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
