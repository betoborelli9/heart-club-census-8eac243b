/**
 * [CAMINHO]: src/lib/heat-scale.ts
 * [MÓDULO]: Escala de cor do Mapa de Calor do clube — regra do dono (17/12/2026, ideia do Vinícius):
 * o fundo do mapa é preto, então "escurecer" fazia o lugar sumir. Agora é o inverso:
 * sem voto = cor natural do mapa (quem chama decide o fundo); com 1 voto o lugar já aparece
 * num tom escuro, só um pouco destacado do mapa, e vai CLAREANDO conforme os votos aumentam
 * (log: poucos votos sobem rápido de tom, o máximo é o mais claro/brilhante).
 */

/** Clube em foco ("coração"): marrom-escuro (1 voto) → laranja claro brilhante (mais votos). */
export const HEAT_PALETTE = ["#4A2614", "#6E3816", "#93501C", "#B86A26", "#D98838", "#F0A75A", "#FFD3A0"];

/** Clube consultado ("invasor", na comparação): roxo escuro → lilás claro (mesma direção da escala). */
export const INVADER_PALETTE = [
  "#2E1A47",
  "#432266",
  "#5C2E8C",
  "#7A3DB8",
  "#9A5BD9",
  "#BD8AF0",
  "#E2C8FF",
];

export function getColorByVotes(value: number, max: number, palette: string[] = HEAT_PALETTE): string {
  if (!value || !max) return "rgba(40,40,40,0.15)";
  if (value <= 1 || max <= 1) return palette[0];
  const t = Math.min(1, Math.max(0, Math.log(value) / Math.log(max)));
  const idx = Math.min(palette.length - 1, Math.floor(t * palette.length));
  return palette[idx];
}
