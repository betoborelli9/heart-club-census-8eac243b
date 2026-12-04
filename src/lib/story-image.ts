/**
 * [CAMINHO]: src/lib/story-image.ts
 * [MÓDULO]: Imagem 1080×1920 para os Stories do Instagram (botão "Stories" do Embaixador).
 * Fundo na cor do time com as 3 listras (regra do dono), logo do Heart Club, nome do clube e o link de convite.
 * O Instagram não aceita link pronto vindo de site: no celular a imagem vai pelo menu de compartilhar do aparelho
 * (o torcedor escolhe Instagram → Stories); no computador ela é baixada.
 */
import { stripePolygons, type TeamPalette } from "@/lib/team-palette";
import logoUrl from "@/assets/logo-384.png";

const W = 1080;
const H = 1920;

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Quebra o texto em linhas que caibam na largura. */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxW: number): string[] {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

export async function buildStoryImage(opts: { palette: TeamPalette; club: string; headline: string; cta: string; link: string }): Promise<Blob | null> {
  const { palette, club, headline, cta, link } = opts;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  try {
    await (document as any).fonts?.ready;
  } catch {
    /* segue com a fonte padrão */
  }

  ctx.fillStyle = palette.primary;
  ctx.fillRect(0, 0, W, H);
  // 3 listras no canto de baixo à direita, na mesma proporção do banner
  const scale = W / 280;
  ctx.save();
  ctx.scale(scale, scale);
  stripePolygons(280, H / scale, 120).forEach((pts, i) => {
    ctx.beginPath();
    pts.split(" ").forEach((p, j) => {
      const [x, y] = p.split(",").map(Number);
      if (j === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    });
    ctx.closePath();
    ctx.fillStyle = palette.stripes[i];
    ctx.fill();
  });
  ctx.restore();

  const fg = palette.onPrimary;
  const logo = await loadImage(logoUrl);
  if (logo) ctx.drawImage(logo, 96, 140, 150, 150);

  ctx.fillStyle = fg;
  ctx.textBaseline = "alphabetic";
  ctx.font = "700 54px Inter, sans-serif";
  ctx.fillText(headline.toUpperCase(), 96, 520);

  ctx.font = "800 190px 'Barlow Condensed', sans-serif";
  const lines = wrap(ctx, club.toUpperCase(), W - 192).slice(0, 3);
  lines.forEach((l, i) => ctx.fillText(l, 96, 720 + i * 180));

  const y = 720 + lines.length * 180 + 40;
  ctx.font = "600 52px Inter, sans-serif";
  ctx.globalAlpha = 0.9;
  wrap(ctx, cta, W - 192).forEach((l, i) => ctx.fillText(l, 96, y + i * 66));
  ctx.globalAlpha = 1;

  // link numa pílula clara (legível sobre qualquer cor de time)
  ctx.font = "700 40px Inter, sans-serif";
  const shown = link.replace(/^https?:\/\//, "");
  const tw = Math.min(ctx.measureText(shown).width, W - 240);
  const py = y + 200;
  ctx.fillStyle = "#FFFFFF";
  ctx.beginPath();
  (ctx as any).roundRect ? (ctx as any).roundRect(96, py, tw + 72, 96, 48) : ctx.rect(96, py, tw + 72, 96);
  ctx.fill();
  ctx.fillStyle = "#0B0B0C";
  ctx.fillText(shown, 132, py + 62, W - 240);

  return new Promise((resolve) => canvas.toBlob((b) => resolve(b), "image/png"));
}
