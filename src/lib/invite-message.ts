/**
 * [CAMINHO]: src/lib/invite-message.ts
 * [MÓDULO]: Texto do convite que o torcedor manda aos amigos (WhatsApp, Telegram, Stories, "mais opções").
 * Dois jeitos, escolhidos por quem convida:
 *  - "neutral": serve para qualquer amigo, NÃO cita clube nenhum (o amigo pode torcer para outro time);
 *  - "club": para quem torce pelo mesmo time, cita o clube ("Ajude o Vila Nova a dominar a sua região").
 * Os dois começam com o primeiro nome de quem convida ("Beto está te convidando a votar…"); sem nome, "Um amigo".
 */
export type InviteKind = "neutral" | "club";

type TFn = (key: string, opts?: Record<string, unknown>) => string;

/** "beto borelli" → "Beto". "Torcedor" (nome genérico do sistema) e vazio → "". */
export function inviterFirstName(full: string | null | undefined): string {
  const first = (full || "").trim().split(/\s+/)[0] || "";
  if (!first || /^torcedor$/i.test(first)) return "";
  return first.charAt(0).toUpperCase() + first.slice(1).toLowerCase();
}

/** Texto do convite SEM o link (o link vai abaixo, em linha própria). */
export function buildInviteText(t: TFn, o: { kind: InviteKind; name?: string | null; club?: string | null }): string {
  const name = inviterFirstName(o.name) || t("invite_share.friend");
  const club = (o.club || "").trim();
  if (o.kind === "club" && club) return t("invite_share.club", { name, club });
  return t("invite_share.neutral", { name });
}
