// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { teamPalette } from "@/lib/team-palette";

// Embaixador (visual novo): banner do embaixador do time, posição na disputa, convite, top 5 e últimas indicações.
const state: { disputa: any; referrals: any[] } = { disputa: null, referrals: [] };

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (name: string) => {
      if (name === "embaixadores_do_time") return Promise.resolve({ data: state.disputa, error: null });
      if (name === "get_my_ambassador_referrals") return Promise.resolve({ data: state.referrals, error: null });
      return Promise.resolve({ data: null, error: null });
    },
  },
}));
// objetos FIXOS (como no site de verdade): um objeto novo a cada renderização faria a página recarregar sem parar
const userCtx = { user: { id: "u1", email: "fan@exemplo.com" }, profile: { codigo_indicacao: "ABC123" }, isLoading: false };
vi.mock("@/contexts/UserContext", () => ({ useUser: () => userCtx }));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => ({ heartClubName: "Vila Nova" }) }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt" }),
}));
vi.mock("@/hooks/useTeamPalette", () => ({
  useTeamPalette: () => ({ palette: teamPalette({ cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" }), crest: null, nickname: "Tigrão", shortName: "VIL", city: null, founded: 1943, loaded: true }),
}));
vi.mock("@/components/PageHeader", () => ({ PageHeader: () => <div data-testid="page-header" /> }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/ambassador/FanaticCities", () => ({ default: () => null }));
vi.mock("@/components/dashboard/ShareTropaModal", () => ({ default: ({ open }: any) => (open ? <div data-testid="share-modal" /> : null) }));
vi.mock("sonner", () => ({ toast: { success: () => {}, error: () => {} } }));

import AmbassadorCenter, { shortName, timeAgoPt } from "./AmbassadorCenter";

const renderPage = () =>
  render(
    <MemoryRouter>
      <AmbassadorCenter />
    </MemoryRouter>,
  );

const top5 = [
  { pos: 1, nome: "Carlos M.", cidade: "Goiânia", indicados: 15, is_me: false },
  { pos: 2, nome: "Ana P.", cidade: "Anápolis", indicados: 11, is_me: false },
  { pos: 3, nome: "Beto B.", cidade: "Goiânia", indicados: 9, is_me: true },
  { pos: 4, nome: "João S.", cidade: null, indicados: 4, is_me: false },
];

describe("Embaixador — página única (visual novo)", () => {
  beforeEach(() => {
    state.disputa = { top: top5, me: { pos: 3, indicados: 9 }, leader_n: 15, leader_days: 12 };
    state.referrals = [];
  });

  it("banner: o embaixador do time (quem tem mais indicados), cidade, há quantos dias no posto e indicados", async () => {
    renderPage();
    const banner = await screen.findByTestId("team-hero-banner");
    expect(within(banner).getByTestId("team-hero-title").textContent).toBe("Carlos M.");
    expect(banner.textContent).toContain("Goiânia");
    expect(banner.textContent).toContain("ambassador_page.ambassador_of");
    expect(banner.textContent).toContain("Tigrão");
    const stats = within(banner).getAllByTestId("team-hero-stat").map((s) => s.textContent);
    expect(stats.join(" ")).toContain("12 ambassador_page.days");
    expect(stats.join(" ")).toContain("15");
    expect(within(banner).getByTestId("team-hero-stripes")).toBeTruthy();
  });

  it("sua posição: 3º com 9 indicados; faltam 7 para virar o embaixador (15 - 9 + 1)", async () => {
    renderPage();
    const box = await screen.findByTestId("my-standing");
    expect(box.textContent).toContain("3º");
    expect(screen.getByTestId("standing-msg").textContent).toContain('"count":7');
    expect(screen.getByTestId("standing-msg").textContent).toContain("Tigrão");
  });

  it("quem lidera recebe a mensagem de parabéns (selo virtual, sem prêmio real)", async () => {
    state.disputa = { top: [{ pos: 1, nome: "Beto B.", cidade: "Goiânia", indicados: 15, is_me: true }], me: { pos: 1, indicados: 15 }, leader_n: 15, leader_days: 0 };
    renderPage();
    await waitFor(() => expect(screen.getByTestId("standing-msg").textContent).toContain("ambassador_page.you_are_ambassador"));
    expect(document.body.textContent).not.toMatch(/pr[eê]mio|prize|premio/i);
  });

  it("sem embaixador ainda: posto livre e convite para ser o primeiro", async () => {
    state.disputa = { top: [], me: null, leader_n: 0, leader_days: null };
    renderPage();
    const banner = await screen.findByTestId("team-hero-banner");
    expect(within(banner).getByTestId("team-hero-title").textContent).toBe("ambassador_page.vacant");
    expect(screen.getByTestId("disputa").textContent).toContain("ambassador_page.contest_empty");
    expect(screen.getByTestId("my-standing").textContent).toContain("–");
  });

  it("disputa pelo posto: top com medalhas e o torcedor destacado ('você')", async () => {
    renderPage();
    const box = await screen.findByTestId("disputa");
    expect(box.textContent).toContain("🥇");
    expect(box.textContent).toContain("🥈");
    expect(box.textContent).toContain("🥉");
    expect(within(box).getByTestId("contest-me").textContent).toContain("Beto B.");
    expect(within(box).getByTestId("contest-me").textContent).toContain("ambassador_page.you");
    expect(within(box).getAllByTestId("contest-row")).toHaveLength(3);
  });

  it("últimas indicações: só quem votou, com nome curto e quanto tempo faz", async () => {
    const hoursAgo = (h: number) => new Date(Date.now() - h * 3600_000).toISOString();
    state.referrals = [
      { indicado_id: "a", nome: "Fulano Silva", voto_created_at: hoursAgo(2) },
      { indicado_id: "b", nome: "Maria Souza", voto_created_at: null }, // ainda sem voto: não conta
      { indicado_id: "c", nome: "pedro alves", voto_created_at: hoursAgo(50) },
    ];
    renderPage();
    const rows = await screen.findAllByTestId("referral-row");
    expect(rows).toHaveLength(2);
    expect(rows[0].textContent).toContain('"name":"Fulano S."');
    expect(rows[0].textContent).toContain("há 2 h");
    expect(rows[1].textContent).toContain('"name":"Pedro A."');
    expect(rows[1].textContent).toContain("há 2 dias");
  });

  it("convite: link pessoal, copiar e abrir o modal de compartilhar que já existe", async () => {
    renderPage();
    const input = (await screen.findByLabelText("ambassador_page.your_link")) as HTMLInputElement;
    expect(input.value).toBe("https://heartclubapp.com/convite?ref=ABC123");
    expect(screen.queryByTestId("share-modal")).toBeNull();
    fireEvent.click(screen.getByTestId("open-share"));
    expect(await screen.findByTestId("share-modal")).toBeTruthy();
  });

  it("botões de compartilhar nas cores das marcas (WhatsApp verde, Telegram azul, E-mail cinza, Compartilhar laranja)", async () => {
    renderPage();
    const share = await screen.findByTestId("open-share");
    expect(share.getAttribute("style")).toContain("rgb(255, 85, 0)");
    expect(screen.getByTestId("share-whatsapp").getAttribute("style")).toContain("rgb(37, 211, 102)");
    expect(screen.getByTestId("share-telegram").getAttribute("style")).toContain("rgb(0, 136, 204)");
    expect(screen.getByTestId("share-email").getAttribute("style")).toContain("rgb(90, 90, 90)");
    expect(screen.getByTestId("share-whatsapp").getAttribute("href")).toContain("https://wa.me/?text=");
  });
});

describe("Embaixador — auxiliares", () => {
  it("nome curto", () => {
    expect(shortName("Carlos Mendes")).toBe("Carlos M.");
    expect(shortName("  ana  ")).toBe("Ana");
    expect(shortName("JOÃO paulo da Silva")).toBe("João P.");
    expect(shortName(null)).toBe("Torcedor");
    expect(shortName("")).toBe("Torcedor");
  });

  it("há quanto tempo", () => {
    const now = new Date("2026-12-02T12:00:00Z").getTime();
    expect(timeAgoPt("2026-12-02T11:59:40Z", now)).toBe("agora");
    expect(timeAgoPt("2026-12-02T11:30:00Z", now)).toBe("há 30 min");
    expect(timeAgoPt("2026-12-02T10:00:00Z", now)).toBe("há 2 h");
    expect(timeAgoPt("2026-12-01T10:00:00Z", now)).toBe("há 1 dia");
    expect(timeAgoPt("2026-11-29T10:00:00Z", now)).toBe("há 3 dias");
    expect(timeAgoPt(null, now)).toBe("");
  });
});
