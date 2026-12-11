// @vitest-environment jsdom
/**
 * TRAVA DE CORES (ordem do dono): nada no app pode aparecer na cor de um rival — verde no Vila Nova, vermelho no Goiás
 * ou no Grêmio, e assim em qualquer rivalidade do mundo. A tela usa só laranja, branco e cinza; as cores fortes ficam no
 * escudo, nas cores cadastradas do próprio time e nos botões de marca (WhatsApp, Telegram, Instagram, Google).
 * Se este teste reprovar, troque a cor: não acrescente exceção.
 * Exceção do dono (10/12/2026): nas telas e quadros que só o administrador master vê (classe .cores-admin, ver
 * src/styles/cores-admin.css) os indicativos voltam a verde/amarelo/vermelho. O torcedor comum nunca recebe essa classe.
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import loadConfig from "tailwindcss/loadConfig";

/** Vermelho, amarelo, verde ou azul de verdade (cinza, branco, preto e laranja passam; roxo é só a comparação do mapa). */
function forbidden(hex: string): boolean {
  const h = hex.length === 4 ? hex.slice(1).split("").map((c) => c + c).join("") : hex.slice(1);
  const [r, g, b] = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  if (max - min < 40) return false;
  const d = max - min;
  const hue = 60 * (max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4);
  return !(hue >= 12 && hue <= 45) && !(hue >= 260 && hue < 330);
}

const BRAND = new Set(["#25d366", "#229ed9", "#d62976", "#4f5bd5"]);
// dados das cores dos clubes, logotipo do Google e telas que só o administrador abre (cores-admin.css: cores do master)
const SKIP = /(components.admin.|GoogleIcon\.tsx|color-names\.ts|teamColors\.ts|mockDashboard\.ts|cores-admin\.css|\.test\.)/;

const FAMILIES = ["green", "emerald", "lime", "teal", "cyan", "sky", "blue", "indigo", "red", "rose", "pink", "amber", "yellow"];
const coresCss = () => readFileSync(join(process.cwd(), "src/styles/cores-admin.css"), "utf8");
/** Variáveis --cor-* de um bloco do cores-admin.css, como #rrggbb. */
const varsOf = (block: string): Record<string, string> =>
  Object.fromEntries(
    [...block.matchAll(/--cor-([a-z]+-\d+):\s*(\d+) (\d+) (\d+);/g)].map((m) => [m[1], "#" + [m[2], m[3], m[4]].map((v) => Number(v).toString(16).padStart(2, "0")).join("")]),
  );
const blockAfter = (css: string, selector: string) => {
  const start = css.indexOf(selector);
  return css.slice(start, css.indexOf("}", start));
};

const files = (dir: string): string[] =>
  readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.(tsx?|css)$/.test(n) ? [p] : [];
  });

describe("cores de rival", () => {
  it("nenhuma cor proibida escrita no código das telas", () => {
    const found: string[] = [];
    for (const file of files("src").filter((f) => !SKIP.test(f))) {
      readFileSync(file, "utf8")
        .split("\n")
        .forEach((line, i) => {
          const hexes = [...line.matchAll(/#(?:[0-9a-fA-F]{6}|[0-9a-fA-F]{3})(?![0-9a-zA-Z_-])/g)].map((m) => m[0]);
          for (const m of line.matchAll(/rgba?\(\s*(\d+)[ ,]+(\d+)[ ,]+(\d+)/g)) hexes.push("#" + [m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, "0")).join(""));
          for (const hex of hexes) if (!BRAND.has(hex.toLowerCase()) && forbidden(hex)) found.push(`${file}:${i + 1} ${hex}`);
        });
    }
    expect(found).toEqual([]);
  });

  it("nenhuma cor sorteada ou montada em tempo de execução (hsl(${...}))", () => {
    const found = files("src")
      .filter((f) => !SKIP.test(f))
      .filter((f) => /hsla?\(\$\{/.test(readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });

  it("classes como text-green-400 ou bg-red-600 pintam laranja, branco ou cinza para o torcedor", () => {
    const colors = (loadConfig(join(process.cwd(), "tailwind.config.ts")).theme as any).extend.colors as Record<string, Record<string, string>>;
    const torcedor = varsOf(blockAfter(coresCss(), ":root {"));
    for (const family of FAMILIES) {
      const shades = Object.entries(colors[family]);
      expect(shades).toHaveLength(11);
      for (const [k, v] of shades) {
        expect(v).toBe(`rgb(var(--cor-${family}-${k}) / <alpha-value>)`);
        expect(torcedor[`${family}-${k}`]).toBeTruthy();
        expect(forbidden(torcedor[`${family}-${k}`])).toBe(false);
      }
    }
  });

  it("nos quadros do master (.cores-admin) os indicativos voltam às cores originais", () => {
    const admin = varsOf(blockAfter(coresCss(), ".cores-admin {"));
    expect(admin["green-500"]).toBe("#22c55e");
    expect(admin["red-500"]).toBe("#ef4444");
    expect(admin["yellow-400"]).toBe("#facc15");
    for (const family of FAMILIES) expect(Object.keys(admin).filter((k) => k.startsWith(family + "-"))).toHaveLength(11);
  });

  it("a classe .cores-admin só aparece em telas e quadros do administrador", () => {
    const allowed = /(components.admin.|MasterAlerts\.tsx|ClubBanner\.tsx|\.test\.)/;
    const usesClass = /className=\{?["'`][^"'`]*\bcores-admin\b|ADMIN_COLOR_CLASS\b/;
    const found = files("src").filter((f) => !allowed.test(f) && !/AdminColorScope\.tsx$/.test(f) && usesClass.test(readFileSync(f, "utf8")));
    expect(found).toEqual([]);
  });
});
