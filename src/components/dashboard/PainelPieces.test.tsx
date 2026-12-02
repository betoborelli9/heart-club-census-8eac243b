// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";

// Peças novas do Painel (visual novo): temporada, mapa da torcida (funções puras), notícias em cartões.
let rpcResult: any = { data: null, error: null };
let newsResult: any = { data: [], error: null };

vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o?.club ? `${k}:${o.club}` : o?.count !== undefined ? `${k}:${o.count}` : k) }),
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: () => Promise.resolve(rpcResult),
    functions: { invoke: () => Promise.resolve(newsResult) },
  },
}));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => <span data-testid="crest" /> }));

import TemporadaCard, { aproveitamento } from "./TemporadaCard";
import { intensity, normGeo, scaleColor, votesByGeoName } from "./MapaTorcidaCard";
import NewsFeedCards from "./NewsFeedCards";

describe("aproveitamento", () => {
  it("calcula pontos ganhos sobre pontos possíveis", () => {
    expect(aproveitamento(51, 38)).toBe(45);
    expect(aproveitamento(114, 38)).toBe(100);
    expect(aproveitamento(0, 10)).toBe(0);
  });
  it("sem jogos não inventa percentual", () => {
    expect(aproveitamento(0, 0)).toBeNull();
    expect(aproveitamento(5, -1)).toBeNull();
  });
});

describe("mapa da torcida (funções puras)", () => {
  it("normaliza acentos e caixa", () => {
    expect(normGeo("  São  Paulo ")).toBe("sao paulo");
    expect(normGeo("Côte d'Ivoire")).toBe("cote d ivoire");
  });
  it("soma votos por país, ajusta apelidos do mapa e ignora 'não informado'", () => {
    const m = votesByGeoName([
      { region: "USA", votes: 3 },
      { region: "United States", votes: 2 },
      { region: "Brasil", votes: 10 },
      { region: "Não informado", votes: 99 },
    ]);
    expect(m.get("united states of america")).toBe(5);
    expect(m.get("brasil")).toBe(10);
    expect(m.has("nao informado")).toBe(false);
  });
  it("com 1 voto o lugar já é pintado; o maior fica em 100%", () => {
    expect(intensity(0, 10)).toBe(0);
    expect(intensity(1, 1000)).toBeGreaterThan(0.3);
    expect(intensity(10, 10)).toBe(1);
  });
});

describe("escala laranja do mapa", () => {
  it("vai do laranja claro ao marrom escuro, sem sair da escala", () => {
    expect(scaleColor(0)).toBe("#f7a35c");
    expect(scaleColor(1)).toBe("#6e2a0b");
    expect(scaleColor(-5)).toBe("#f7a35c");
    expect(scaleColor(9)).toBe("#6e2a0b");
    expect(scaleColor(0.5)).toMatch(/^#[0-9a-f]{6}$/);
  });
});

describe("TemporadaCard", () => {
  beforeEach(() => {
    rpcResult = { data: null, error: null };
  });
  it("mostra gols, vitórias e aproveitamento quando há temporada", async () => {
    rpcResult = { data: { liga: "Série B", temporada: 2026, jogos: 38, vitorias: 14, gols_pro: 45, gols_contra: 41, pontos: 51 }, error: null };
    render(<TemporadaCard teamId={2618} accent="#C60C30" />);
    await waitFor(() => expect(screen.getByTestId("temporada-card")).toBeTruthy());
    const stats = screen.getAllByTestId("season-stat").map((e) => e.textContent);
    expect(stats.join("|")).toContain("45");
    expect(stats.join("|")).toContain("41");
    expect(stats.join("|")).toContain("14");
    expect(stats.join("|")).toContain("45%");
  });
  it("clube sem campeonato: o cartão não aparece", async () => {
    rpcResult = { data: null, error: null };
    render(<TemporadaCard teamId={999} accent="#C60C30" />);
    await new Promise((r) => setTimeout(r, 20));
    expect(screen.queryByTestId("temporada-card")).toBeNull();
  });
  it("sem time não consulta nem aparece", () => {
    render(<TemporadaCard teamId={null} accent="#C60C30" />);
    expect(screen.queryByTestId("temporada-card")).toBeNull();
  });
});

describe("NewsFeedCards (cartões)", () => {
  it("mostra no máximo 3 cartões, só manchete e fonte, sem foto de terceiros", async () => {
    const now = new Date().toISOString();
    newsResult = {
      data: {
        windowDays: 2,
        data: [1, 2, 3, 4, 5].map((i) => ({ title: `Manchete numero ${i} do time grande aqui`, link: `https://x.test/${i}`, source: "Fonte", pubDate: now })),
      },
      error: null,
    };
    render(<NewsFeedCards variant="cards" teamName="Vila Nova" nickname="Tigre" bgColor="#C60C30" onSeeAll={() => {}} />);
    await waitFor(() => expect(screen.getAllByTestId("news-card").length).toBe(3));
    expect(screen.getByTestId("news-see-all")).toBeTruthy();
    for (const a of screen.getAllByTestId("news-card")) expect(a.querySelector("img")).toBeNull();
  });
  it("sem notícias mostra a frase vazia, sem quebrar", async () => {
    newsResult = { data: { data: [] }, error: null };
    render(<NewsFeedCards variant="cards" teamName="Vila Nova" />);
    await waitFor(() => expect(screen.getByText("news.empty_48h")).toBeTruthy());
  });
});
