import type { Config } from "tailwindcss";

// REGRA DO DONO: para o torcedor comum nada pode aparecer na cor de um rival (verde no Vila Nova, vermelho no Goiás ou no Grêmio…).
// As classes de cor verde/vermelho/azul/amarelo leem variáveis de src/styles/cores-admin.css: para o torcedor elas valem laranja
// (a cor do Heart Club), branco ou cinza; dentro de .cores-admin (telas e quadros que só o master vê) voltam às cores originais.
const SHADES = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const porPublico = (family: string) => Object.fromEntries(SHADES.map((k) => [k, `rgb(var(--cor-${family}-${k}) / <alpha-value>)`]));

export default {
  darkMode: ["class"],
  content: ["./pages/**/*.{ts,tsx}", "./components/**/*.{ts,tsx}", "./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  prefix: "",
  // Design novo Heart Club: tokens (cores hc-*, raios, sombras, tempos de animação) — ver heartclub-design/DESIGN-SYSTEM.md
  presets: [require("./tailwind.hc-preset.cjs")],
  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },
    extend: {
      fontFamily: {
        display: ['"Barlow Condensed"', 'system-ui', 'sans-serif'],
        body: ['Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        popover: {
          DEFAULT: "hsl(var(--popover))",
          foreground: "hsl(var(--popover-foreground))",
        },
        card: {
          DEFAULT: "hsl(var(--card))",
          foreground: "hsl(var(--card-foreground))",
        },
        sidebar: {
          DEFAULT: "hsl(var(--sidebar-background))",
          foreground: "hsl(var(--sidebar-foreground))",
          primary: "hsl(var(--sidebar-primary))",
          "primary-foreground": "hsl(var(--sidebar-primary-foreground))",
          accent: "hsl(var(--sidebar-accent))",
          "accent-foreground": "hsl(var(--sidebar-accent-foreground))",
          border: "hsl(var(--sidebar-border))",
          ring: "hsl(var(--sidebar-ring))",
        },
        green: porPublico("green"),
        emerald: porPublico("emerald"),
        lime: porPublico("lime"),
        teal: porPublico("teal"),
        cyan: porPublico("cyan"),
        sky: porPublico("sky"),
        blue: porPublico("blue"),
        indigo: porPublico("indigo"),
        red: porPublico("red"),
        rose: porPublico("rose"),
        pink: porPublico("pink"),
        amber: porPublico("amber"),
        yellow: porPublico("yellow"),
        orange: {
          DEFAULT: "hsl(24 100% 50%)",
          50: "hsl(30 100% 95%)",
          100: "hsl(28 100% 88%)",
          200: "hsl(26 100% 76%)",
          300: "hsl(25 100% 65%)",
          400: "hsl(24 100% 55%)",
          500: "hsl(24 100% 50%)",
          600: "hsl(22 100% 45%)",
          700: "hsl(20 100% 38%)",
          800: "hsl(18 100% 30%)",
          900: "hsl(16 100% 22%)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
      },
      keyframes: {
        "accordion-down": {
          from: { height: "0" },
          to: { height: "var(--radix-accordion-content-height)" },
        },
        "accordion-up": {
          from: { height: "var(--radix-accordion-content-height)" },
          to: { height: "0" },
        },
        "pulse-glow": {
          "0%, 100%": { boxShadow: "0 0 15px rgba(255, 102, 0, 0.3)" },
          "50%": { boxShadow: "0 0 30px rgba(255, 102, 0, 0.6)" },
        },
      },
      animation: {
        "accordion-down": "accordion-down 0.2s ease-out",
        "accordion-up": "accordion-up 0.2s ease-out",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
      },
    },
  },
  plugins: [require("tailwindcss-animate")],
} satisfies Config;
