/**
 * [CAMINHO]: src/lib/heat-scale.ts
 * [MÓDULO]: Escala de cor do Mapa de Calor do clube — regra do dono:
 * sem voto = cor natural do mapa (quem chama decide o fundo); com 1 voto o lugar já pinta
 * no tom mais claro e vai escurecendo conforme os votos naquele lugar aumentam
 * (log: poucos votos sobem rápido de tom, o máximo é o mais escuro).
 * Restaurada do site antigo (pré-layout novo, 81933d2): o layout novo tinha invertido
 * a escala (escuro = poucos votos, claro = muitos).
 */

/** Clube em foco ("coração"): laranja claro → marrom-escuro. */
export const HEAT_PALETTE = ["#F7A35C", "#E08F4F", "#C97B41", "#B36734", "#9C5226", "#853E19", "#6E2A0B"];

/** Clube consultado ("invasor", na comparação): lilás claro → roxo escuro (mesma direção da escala). */
export const INVADER_PALETTE = [
  "#e9c2ff",
  "#cf95ff",
  "#b066ff",
  "#9333ea",
  "#7322c2",
  "#561799",
  "#380c66",
];

export function getColorByVotes(value: number, max: number, palette: string[] = HEAT_PALETTE): string {
  if (!value || !max) return "rgba(40,40,40,0.15)";
  if (value <= 1 || max <= 1) return palette[0];
  const t = Math.min(1, Math.max(0, Math.log(value) / Math.log(max)));
  const idx = Math.min(palette.length - 1, Math.floor(t * palette.length));
  return palette[idx];
}
