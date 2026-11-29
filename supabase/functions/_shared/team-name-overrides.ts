/**
 * [CAMINHO]: supabase/functions/_shared/team-name-overrides.ts
 * [MÓDULO]: Nome ATUAL de clubes que mudaram de nome e a API-Football ainda mostra com o nome antigo.
 * Chave = id do time na API-Football. Vale para tabela, próximos jogos e "todos os jogos".
 */
export const TEAM_NAME_OVERRIDES: Record<number, string> = {
  23306: "Agro", // ABECAT Ouvidorense virou Agro Esporte Clube (fusão com o Agro EC, ago/2026)
};

/** Nome a mostrar para o time: o atual, se ele mudou de nome; senão, o que veio da API. */
export function teamDisplayName(id: number | null | undefined, name: string | null | undefined): string | null | undefined {
  if (id && TEAM_NAME_OVERRIDES[id]) return TEAM_NAME_OVERRIDES[id];
  return name;
}
