/**
 * [CAMINHO]: src/lib/team-palette.ts
 * [MÓDULO]: Cores do time para o visual novo (banner, botões, destaques) — SEMPRE as cores oficiais do cadastro do clube.
 * Cada clube com a sua cor: nada verde no Vila Nova nem no Atlético-GO, nada vermelho no Goiás. Escudos de OUTROS times
 * aparecem com as próprias cores (isso pode). Só decide cor a partir do que o cadastro tem; nunca inventa.
 */
import { cleanHex, luminance, HEART_ORANGE } from "@/lib/entry-accent";

export type TeamColors = { cor_primaria?: string | null; cor_secundaria?: string | null; cor_terciaria?: string | null; cor_quarta?: string | null } | null | undefined;

export type TeamPalette = {
  /** fundo do banner / cor principal do time */
  primary: string;
  /** cor de destaque que aparece bem sobre fundo escuro (botões, bordas, textos) */
  accent: string;
  /** cores das 3 listras do banner (as cores secundárias; time tricolor: uma cor por listra) */
  stripes: [string, string, string];
  /** as 4 fatias da faixa fina no topo da tela */
  strip: [string, string, string, string];
  /** cor do texto sobre o fundo primário (branco ou quase preto) */
  onPrimary: string;
  /** o cadastro tem cor deste time? (false = usa o laranja do Heart Club) */
  hasColors: boolean;
};

const WHITE = "#FFFFFF";
const NEAR_BLACK = "#0A0A0A";

/** Branco ou preto, o que ler melhor sobre o fundo dado. */
export function textOn(bg: string): string {
  const c = cleanHex(bg);
  if (!c) return WHITE;
  return luminance(c) > 0.45 ? NEAR_BLACK : WHITE;
}

export function teamPalette(colors: TeamColors): TeamPalette {
  const list = [colors?.cor_primaria, colors?.cor_secundaria, colors?.cor_terciaria, colors?.cor_quarta].map(cleanHex).filter((c): c is string => !!c);
  if (!list.length) {
    const o = HEART_ORANGE.toUpperCase();
    return { primary: o, accent: o, stripes: [WHITE, WHITE, WHITE], strip: [o, o, o, o], onPrimary: WHITE, hasColors: false };
  }
  const primary = list[0];
  const others = list.slice(1).filter((c) => c !== primary);
  // listras: as cores secundárias (uma por listra); com uma só secundária, as 3 listras levam ela; sem nenhuma, branco
  const pool = others.length ? others : [textOn(primary) === WHITE ? WHITE : NEAR_BLACK];
  const stripes: [string, string, string] = [pool[0 % pool.length], pool[1 % pool.length], pool[2 % pool.length]];
  const visible = (c: string) => {
    const l = luminance(c);
    return l > 0.02 && l < 0.85;
  };
  const accent = list.find(visible) ?? HEART_ORANGE.toUpperCase();
  const second = list.find((c) => c !== primary) ?? primary;
  return { primary, accent, stripes, strip: [primary, second, primary, second], onPrimary: textOn(primary), hasColors: true };
}

/** Geometria das 3 listras (SVG): bem deitadas (~38° da horizontal), coladas (13 px de largura, 7 px de vão), saem da lateral
 *  direita e descem até o fim do banner. Devolve os 3 polígonos no sistema de coordenadas do SVG (largura W × altura H). */
export const STRIPE_ANGLE_DEG = 38;
export const STRIPE_WIDTH = 13;
export const STRIPE_GAP = 7;

export function stripePolygons(W = 280, H = 200, startX = 70): string[] {
  const rad = (STRIPE_ANGLE_DEG * Math.PI) / 180;
  const t = Math.tan(rad);
  const horizontal = (px: number) => px / Math.sin(rad); // largura medida na horizontal
  const w = horizontal(STRIPE_WIDTH);
  const g = horizontal(STRIPE_GAP);
  const out: string[] = [];
  for (let i = 0; i < 3; i++) {
    const c = startX + i * (w + g); // onde a listra encosta na borda de baixo
    const yRight = (cc: number) => H - t * (W - cc); // onde a reta chega na borda direita
    const pts = [
      [c, H],
      [c + w, H],
      [W, yRight(c + w)],
      [W, yRight(c)],
    ];
    out.push(pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(" "));
  }
  return out;
}

const CREST_PLATE_LIGHT = "#E4E4E8";

/**
 * Fundo do círculo do escudo nos cartões com a cor do time: o tom escuro da cor principal (metade do caminho até o preto),
 * para estrelas amarelas e bordas brancas não sumirem como sumiam no branco. Time de cor clara (camisa branca etc.):
 * cinza bem claro. Sem cor no cadastro: branco, como antes.
 */
export function crestPlateBg(palette: Pick<TeamPalette, "primary" | "hasColors">): string {
  const c = cleanHex(palette.primary);
  if (!palette.hasColors || !c) return WHITE;
  if (luminance(c) > 0.6) return CREST_PLATE_LIGHT;
  const n = parseInt(c.slice(1), 16);
  const ch = (v: number) => Math.round(v * 0.5 + 0x0b * 0.5); // mistura com o fundo do site (#0B0B0C), sem ficar preto puro
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}
