/**
 * [CAMINHO]: src/lib/club-banner.ts
 * [MÓDULO]: Banner 1080×1440 com QR Code de votação de um clube (para enviar a presidentes/parceiros pelo WhatsApp).
 * Mesmo desenho do banner do CRAC (21/12/2026): logo do Heart Club + escudo do clube, chamada da torcida,
 * QR Code (com o escudo no meio) que abre /time/<clube>-<código> já com o clube escolhido, e o endereço votenoseutime.com.br.
 */
import qrcode from "qrcode-generator";
import logoUrl from "@/assets/logo-heartclub-oficial.png"; // logo OFICIAL (faixa azul curva), nunca logo.png

export const BANNER_W = 1080;
export const BANNER_H = 1440;
export const SITE_HOST = "votenoseutime.com.br";

export function loadImage(src: string | null | undefined): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (!src) return resolve(null);
    const img = new Image();
    if (/^https?:/i.test(src)) img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Matriz do QR Code (correção alta: aguenta o escudo no meio). */
export function qrMatrix(text: string): boolean[][] {
  const qr = qrcode(0, "H");
  qr.addData(text, "Byte");
  qr.make();
  const n = qr.getModuleCount();
  return Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => qr.isDark(r, c)));
}

/**
 * O módulo fica debaixo do escudo do meio? Esses não são desenhados: o espaço branco termina certinho
 * na grade do QR, sem risquinhos pretos cortados em volta do escudo.
 */
export function underCrest(n: number, r: number, c: number): boolean {
  const mid = (n - 1) / 2;
  const half = Math.ceil(((92 * n) / 390 - 1) / 2); // cobre pelo menos 92 px dos 390 do QR
  return Math.abs(r - mid) <= half && Math.abs(c - mid) <= half;
}

/** Divide o texto em linhas que cabem na largura. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/).filter(Boolean)) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Fonte que faz a linha caber (diminui até o mínimo). */
function fit(ctx: CanvasRenderingContext2D, text: string, font: (px: number) => string, start: number, min: number, maxW: number) {
  let px = start;
  ctx.font = font(px);
  while (px > min && ctx.measureText(text).width > maxW) ctx.font = font((px -= 2));
  return px;
}

function drawContain(ctx: CanvasRenderingContext2D, img: HTMLImageElement, cx: number, cy: number, maxW: number, maxH: number) {
  const k = Math.min(maxW / img.width, maxH / img.height);
  const w = img.width * k;
  const h = img.height * k;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h);
}

export type BannerOptions = {
  clubName: string;
  /** "TORCIDA DO LEÃO DO SUL," */
  headline: string;
  link: string;
  crest: HTMLImageElement | null;
  scale?: number;
};

export async function drawClubBanner(canvas: HTMLCanvasElement, o: BannerOptions): Promise<void> {
  const s = o.scale ?? 2;
  canvas.width = BANNER_W * s;
  canvas.height = BANNER_H * s;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  try {
    // espera as fontes do site no máximo 3 s (sem internet boa, desenha com a fonte padrão em vez de travar)
    await Promise.race([
      Promise.all([
        document.fonts?.load("800 100px 'Barlow Condensed'"),
        document.fonts?.load("400 40px Inter"),
        document.fonts?.load("700 60px Inter"),
      ]),
      new Promise((r) => setTimeout(r, 3000)),
    ]);
  } catch {
    /* segue com a fonte padrão */
  }
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, BANNER_W, BANNER_H);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const cx = BANNER_W / 2;

  // Topo: logo do Heart Club | escudo do clube
  const logo = await loadImage(logoUrl);
  if (o.crest) {
    if (logo) drawContain(ctx, logo, cx - 190, 206, 330, 330);
    drawContain(ctx, o.crest, cx + 190, 206, 280, 290);
  } else if (logo) drawContain(ctx, logo, cx, 206, 330, 330);

  // Chamada
  const head = o.headline.toUpperCase();
  const display = (px: number) => `800 ${px}px 'Barlow Condensed', sans-serif`;
  const hp = fit(ctx, head, display, 92, 56, BANNER_W - 120);
  let y = 470;
  ctx.fillStyle = "#FF6B00"; // laranja do Heart Club (regra: nada de cor de time rival)
  if (hp <= 56) {
    ctx.font = display(80);
    const lines = wrap(ctx, head, BANNER_W - 120).slice(0, 2);
    lines.forEach((l, i) => ctx.fillText(l, cx, y + i * 80));
    y += (lines.length - 1) * 80;
  } else ctx.fillText(head, cx, y);
  ctx.fillStyle = "#fff";
  fit(ctx, "CHEGOU A SUA VEZ!", display, 104, 60, BANNER_W - 120);
  ctx.fillText("CHEGOU A SUA VEZ!", cx, y + 104);

  ctx.fillStyle = "#eee";
  ctx.font = "400 38px Inter, sans-serif";
  const sub = wrap(ctx, `Vote no ${o.clubName} no maior censo de torcidas do mundo`, 640).slice(0, 2);
  sub.forEach((l, i) => ctx.fillText(l, cx, y + 178 + i * 50));

  // QR Code num cartão branco, com o escudo no meio
  const card = 474;
  const top = y + 178 + sub.length * 50 + 6;
  const left = cx - card / 2;
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  (ctx as any).roundRect ? (ctx as any).roundRect(left, top, card, card, 28) : ctx.rect(left, top, card, card);
  ctx.fill();
  const m = qrMatrix(o.link);
  const cell = 390 / m.length;
  ctx.fillStyle = "#000";
  m.forEach((row, r) => row.forEach((on, c) => on && !(o.crest && underCrest(m.length, r, c)) && ctx.fillRect(left + 42 + c * cell, top + 42 + r * cell, cell + 0.4, cell + 0.4)));
  if (o.crest) {
    drawContain(ctx, o.crest, cx, top + card / 2, 76, 80);
  }

  ctx.fillStyle = "#FFFFFF";
  ctx.font = "700 60px Inter, sans-serif";
  ctx.fillText(SITE_HOST, cx, top + card + 88);
  ctx.fillStyle = "#bbb";
  ctx.font = "400 30px Inter, sans-serif";
  ctx.fillText("É grátis · 30 segundos · Google ou e-mail", cx, top + card + 140);
}

/** Texto que vai junto da imagem no WhatsApp. */
export function bannerMessage(clubName: string, link: string): string {
  return `Olá! Este é o QR Code do censo da torcida do ${clubName} no Heart Club, o maior censo de torcidas do mundo. O torcedor aponta a câmera, cai direto no ${clubName} e vota em 30 segundos, com Google ou e-mail: ${link}`;
}
