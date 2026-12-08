/**
 * [CAMINHO]: supabase/functions/_shared/rivals-review.ts
 * [MÓDULO]: Regras da lista de rivais (sem rede nem banco, para poder ser testada).
 *  - O torcedor pede para INCLUIR ou RETIRAR um rival do clube do coração.
 *  - Só entra o que a IA confirmar; o resto fica pendente para o administrador decidir.
 *  - O que foi confirmado ou decidido vale por cima de qualquer pesquisa automática futura.
 */

/** Todos os rivais entram; o número só serve de trava contra preenchimento abusivo. */
export const MAX_RIVALS = 20;

export type RivalAction = "incluir" | "retirar";
export type RivalChange = { action: RivalAction; name: string };
export type RivalCheck = { agrees: boolean; reasoning: string };

export const RIVAL_FIELD: Record<RivalAction, string> = { incluir: "rivais_incluir", retirar: "rivais_retirar" };
export const actionOfField = (field: string): RivalAction | null =>
  field === RIVAL_FIELD.incluir ? "incluir" : field === RIVAL_FIELD.retirar ? "retirar" : null;

/** "Goiás Esporte Clube", "Goias" e "GOIÁS EC" são o mesmo clube. */
export function rivalKey(name: unknown): string {
  return String(name || "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\b(fc|ec|ac|cf|sc|club|clube|futebol|football|esporte|esportes|sociedade|associacao)\b/g, " ")
    .replace(/[^a-z0-9]+/g, "");
}

const unique = (list: string[]) => list.filter((n, i) => rivalKey(n) && list.findIndex((o) => rivalKey(o) === rivalKey(n)) === i);

/** A lista como veio da tela ("A, B, C"). */
export function parseRivals(value: string): string[] {
  return unique(
    String(value || "")
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.length <= 80),
  ).slice(0, MAX_RIVALS);
}

/** O que o torcedor mudou em relação ao cadastro. */
export function diffRivals(current: string[], wanted: string[]): RivalChange[] {
  const has = (list: string[], name: string) => list.some((o) => rivalKey(o) === rivalKey(name));
  return [
    ...wanted.filter((n) => !has(current, n)).map((name): RivalChange => ({ action: "incluir", name })),
    ...current.filter((n) => !has(wanted, n)).map((name): RivalChange => ({ action: "retirar", name })),
  ];
}

/** Aplica inclusões e retiradas, na ordem, sobre uma lista. */
export function applyRivalChanges(list: string[], changes: RivalChange[]): string[] {
  let out = unique(list);
  for (const c of changes) {
    const key = rivalKey(c.name);
    if (!key) continue;
    if (c.action === "retirar") out = out.filter((n) => rivalKey(n) !== key);
    else if (!out.some((n) => rivalKey(n) === key)) out = [...out, c.name];
  }
  return out.slice(0, MAX_RIVALS);
}

/**
 * Junta a pesquisa nova à lista que já existe: a pesquisa automática só ACRESCENTA, nunca tira.
 * (Tirar um rival passa pela correção do torcedor e, se a IA discordar, pelo administrador.)
 */
export function mergeRivals(current: string[], found: string[]): string[] {
  return unique([...current, ...found].filter(Boolean)).slice(0, MAX_RIVALS);
}

/** Sem pesquisa, ou com mais de 60 dias, a lista é pesquisada de novo. */
export function searchDue(searchedAt: string | null | undefined, now = Date.now()): boolean {
  const at = searchedAt ? new Date(searchedAt).getTime() : NaN;
  return !Number.isFinite(at) || now - at > 60 * 24 * 60 * 60 * 1000;
}

/** O nome sem as palavras que todo clube tem ("Clube Atlético Mineiro" → "atletico mineiro"). */
export function clubWords(name: unknown): string {
  return String(name || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .replace(/\b(clube|club|futebol|futbol|football|fc|ec|sc|ac|cf|cr|se|fr|sport|esporte|esportivo|esportiva|sociedade|associacao|regatas|de|da|do|e)\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** Só é o mesmo clube se as palavras que sobram são as MESMAS: melhor ficar sem escudo do que mostrar o de outro. */
export function sameClub(a: unknown, b: unknown): boolean {
  const words = clubWords(a);
  return !!words && words === clubWords(b);
}

/** Nomes por extenso que o nosso cadastro escreve de outro jeito. */
const ALIASES: Record<string, string> = {
  "atletico mineiro": "Atletico-MG",
  "atletico mg": "Atletico-MG",
  "america mineiro": "America Mineiro",
  "america mg": "America Mineiro",
  "america rj": "América RJ",
  "america rn": "America-RN",
  "corinthians paulista": "Corinthians",
  "athletico paranaense": "Atletico Paranaense",
  "atletico pr": "Atletico Paranaense",
};

/** O nome do rival como está no cadastro. O país do clube desfaz homônimos (Athletic, de Bilbau ou de Minas). */
export function canonicalRival(name: string, clubCountry?: string | null): string {
  const words = clubWords(name);
  if (words === "athletic" && /spain|espanha/i.test(clubCountry || "")) return "Athletic Bilbao";
  if (words === "america" && /football/i.test(name)) return "América RJ";
  return ALIASES[words] || name;
}

/**
 * Lê a resposta da IA. Só conta o que veio claro (concorda: true/false) para um pedido que existe;
 * o que faltar fica sem parecer e vai para o administrador.
 */
export function readRivalChecks(raw: unknown, changes: RivalChange[]): (RivalCheck | null)[] {
  const items: any[] = Array.isArray((raw as any)?.itens) ? (raw as any).itens : [];
  return changes.map((c) => {
    const found = items.find((i) => i?.acao === c.action && rivalKey(i?.nome) === rivalKey(c.name));
    if (!found || typeof found.concorda !== "boolean") return null;
    return { agrees: found.concorda, reasoning: String(found.motivo || "").slice(0, 280) };
  });
}
