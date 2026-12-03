/**
 * [CAMINHO]: src/lib/entry-accent.ts
 * [MÓDULO]: Cor do time do coração na porta de entrada (faixa do topo, brilho, quadrinho escolhido, cartão "Seu voto").
 * A cor vem do cadastro do clube ("Cores oficiais"): cada clube com a sua. Nunca inventa cor.
 * Em tema escuro, cor quase preta ou quase branca não aparece bem: cai para a secundária e, se nenhuma servir, para o laranja do Heart Club.
 */

export const HEART_ORANGE = "#FF5500";

type ClubColors = { cor_primaria?: string | null; cor_secundaria?: string | null; cor_terciaria?: string | null } | null | undefined;

/** "#abc" / "#aabbcc" → "#aabbcc"; qualquer outra coisa → null. */
export function cleanHex(v?: string | null): string | null {
  const s = (v || "").trim();
  const m = s.match(/^#([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (!m) return null;
  const h = m[1].length === 3 ? m[1].split("").map((c) => c + c).join("") : m[1];
  return `#${h.toUpperCase()}`;
}

/** Luminância relativa (0 preto … 1 branco). */
export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((c) => {
    const v = c / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}

const visibleOnDark = (hex: string) => {
  const l = luminance(hex);
  return l > 0.02 && l < 0.85;
};

/** Cor de destaque (borda, brilho, botões) e as 4 fatias da faixa fina do topo. */
export function entryAccent(club?: ClubColors): { main: string; strip: string[] } {
  const colors = [club?.cor_primaria, club?.cor_secundaria, club?.cor_terciaria].map(cleanHex).filter((c): c is string => !!c);
  if (!colors.length) return { main: HEART_ORANGE, strip: [HEART_ORANGE, HEART_ORANGE, HEART_ORANGE, HEART_ORANGE] };
  const main = colors.find(visibleOnDark) ?? HEART_ORANGE;
  const second = colors.find((c) => c !== main) ?? main;
  return { main, strip: [colors[0], second, colors[0], second] };
}

/**
 * Cores do cartão "Seu voto" (tela 02 do design novo): fundo na cor primária do clube com texto SEMPRE branco,
 * e a faixa diagonal na secundária. Cor clara demais para texto branco (ex.: branco) cai para a próxima cor do cadastro;
 * se nenhuma servir, usa o laranja do Heart Club. Nunca inventa cor.
 */
export function clubCardColors(club?: ClubColors): { primary: string; secondary: string } {
  const colors = [club?.cor_primaria, club?.cor_secundaria, club?.cor_terciaria].map(cleanHex).filter((c): c is string => !!c);
  const primary = colors.find((c) => luminance(c) < 0.45) ?? HEART_ORANGE;
  const secondary = colors.find((c) => c !== primary) ?? "#FFFFFF";
  return { primary, secondary };
}
