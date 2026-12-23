/**
 * [CAMINHO]: src/lib/display-name.ts
 * [MÓDULO]: Regras do "Seu nome" (Gerenciar meus dados). O nome aparece para outras pessoas (lista de embaixadores,
 * convite enviado aos amigos, saudação dos e-mails), por isso: 2 a 40 letras, sem link, sem e-mail e sem palavrão.
 */
export const DISPLAY_NAME_MIN = 2;
export const DISPLAY_NAME_MAX = 40;

export type DisplayNameCheck = { ok: true; value: string } | { ok: false; reason: "short" | "long" | "link" | "email" | "bad" };

// palavrões comuns (pt/es/en), comparados como PALAVRA inteira e sem acento (não pega "Cunha", "Assis" etc.)
const BAD = new Set([
  "porra", "caralho", "merda", "puta", "puto", "putaria", "buceta", "boceta", "viado", "veado", "fdp", "pqp", "vsf", "tnc",
  "foda", "fodase", "foder", "fodido", "bosta", "arrombado", "arrombada", "corno", "otario", "otaria", "cuzao", "babaca",
  "piranha", "vagabunda", "vagabundo", "rapariga", "punheta", "pinto", "rola", "xota", "xoxota", "cacete",
  "mierda", "puto", "pendejo", "cabron", "verga", "coño", "cono",
  "fuck", "fucker", "shit", "bitch", "cunt", "dick", "pussy", "asshole", "nigger", "nigga", "faggot",
]);

const plain = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();

/** Tem palavrão? `allow`: palavras que são nome de lugar de verdade ("Bairro Pinto", "Riacho do Veado"). */
export const hasBadWord = (value: string, allow: string[] = []) =>
  plain(value).split(/[^a-z0-9ñ]+/).some((w) => BAD.has(w) && !allow.includes(w));

/** Limpa (espaços repetidos, bordas) e confere o nome. */
export function checkDisplayName(raw: string): DisplayNameCheck {
  const value = (raw || "").replace(/\s+/g, " ").trim();
  if (value.length < DISPLAY_NAME_MIN) return { ok: false, reason: "short" };
  if (value.length > DISPLAY_NAME_MAX) return { ok: false, reason: "long" };
  if (/\S+@\S+/.test(value)) return { ok: false, reason: "email" };
  if (/(https?:\/\/|www\.|\.(com|net|org|br|io|me|ly|gg)\b)/i.test(value)) return { ok: false, reason: "link" };
  if (hasBadWord(value)) return { ok: false, reason: "bad" };
  return { ok: true, value };
}

export const DISPLAY_NAME_ERRORS: Record<Exclude<DisplayNameCheck, { ok: true }>["reason"], string> = {
  short: `O nome precisa ter pelo menos ${DISPLAY_NAME_MIN} letras.`,
  long: `O nome pode ter no máximo ${DISPLAY_NAME_MAX} letras.`,
  email: "Não use e-mail no nome: ele aparece para outras pessoas.",
  link: "Não use links no nome.",
  bad: "Esse nome não é permitido. Escolha outro.",
};
