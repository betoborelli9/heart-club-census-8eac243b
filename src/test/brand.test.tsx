/**
 * Regressão dos bugs #1 (favicon não quadrado, com texto) e #2 (logo de 1000 px ilegível no cabeçalho)
 * — heartclub-design/BUGS-E-MELHORIAS.md.
 */
import { describe, it, expect } from "vitest";
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { render, screen } from "@testing-library/react";
import { HeartLogo } from "@/components/brand/HeartLogo";

const root = resolve(__dirname, "../..");

function pngSize(file: string) {
  const buf = readFileSync(file);
  return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
}

describe("marca: favicon e ícones", () => {
  const html = readFileSync(resolve(root, "index.html"), "utf8");
  const icons = [...html.matchAll(/<link rel="icon" href="([^"]+)"/g)].map((m) => m[1]);

  it("aponta para favicons que existem (SVG + PNG 16/32/48)", () => {
    expect(icons).toContain("/favicon.svg");
    for (const s of ["/favicon-16.png", "/favicon-32.png", "/favicon-48.png"]) expect(icons).toContain(s);
    for (const href of icons) expect(existsSync(resolve(root, "public" + href))).toBe(true);
  });

  it("não usa mais o favicon antigo de 940 × 788", () => {
    expect(html).not.toContain("heart-favicon.png");
  });

  it("todo favicon/ícone PNG é quadrado", () => {
    const manifest = JSON.parse(readFileSync(resolve(root, "public/manifest.webmanifest"), "utf8"));
    const pngs = [...icons.filter((h) => h.endsWith(".png")), ...manifest.icons.map((i: { src: string }) => i.src)];
    for (const href of pngs) {
      const { w, h } = pngSize(resolve(root, "public" + href));
      expect(w, href).toBe(h);
    }
  });
});

describe("HeartLogo", () => {
  it("sozinho: só o coração, com nome acessível", () => {
    render(<HeartLogo size={34} />);
    const img = screen.getByRole("img", { name: "Heart Club" });
    expect(img.getAttribute("src")).toMatch(/heart-club-mark/);
    expect(img).toHaveAttribute("width", "34");
  });

  it("com nome: coração decorativo + texto HEART CLUB legível", () => {
    render(<HeartLogo withName />);
    expect(screen.getByText("Heart Club")).toBeInTheDocument();
    expect(screen.queryByRole("img", { name: "Heart Club" })).toBeNull();
  });
});
