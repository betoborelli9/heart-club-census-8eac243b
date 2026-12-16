/**
 * [CAMINHO]: src/lib/staff.ts
 * [MÓDULO]: Quem entra no painel Admin. "gestor" vê tudo e aprova ou recusa votos; só o dono (e "admin") apaga,
 * reseta ou muda configurações. A trava de verdade é no banco; aqui é só o que a tela mostra.
 */
import { isMasterEmail } from "@/lib/master";

export function isStaff(email?: string | null, role?: string | null): boolean {
  return isMasterEmail(email) || role === "admin" || role === "gestor";
}

export function canManage(email?: string | null, role?: string | null): boolean {
  return isMasterEmail(email) || role === "admin";
}
