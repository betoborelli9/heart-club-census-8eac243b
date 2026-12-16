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
const userCtx = { user: { id: "u1", email: "fan@exemplo.com" as string }, profile: { codigo_indicacao: "ABC123" }, isLoading: false };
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
const flag = { enabled: true, ready: true };
vi.mock("@/lib/feature-flags", () => ({ useFeatureFlag: () => flag }));
const shares: string[] = [];
vi.mock("@/lib/share-log", () => ({ logShare: (c: string) => shares.push(c) }));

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

  it("posto: banner do time (3 listras) com o embaixador, cidade, indicados e há quantos dias no posto", async () => {
    renderPage();
    const banner = await screen.findByTestId("team-hero-banner");
    expect(within(banner).getByTestId("team-hero-title").textContent).toBe("Carlos M.");
    expect(banner.textContent).toContain("Goiânia");
    expect(banner.textContent).toContain("ambassador_page.ambassador_of");
    expect(banner.textContent).toContain("Tigrão");
    expect(banner.textContent).toContain("15 ambassador_page.referred");
    expect(banner.textContent).toContain('ambassador_page.leader_days:{"count":12}');
    expect(within(banner).getByTestId("team-hero-stripes")).toBeTruthy();
  });

  it("nível: mesma conta da disputa (indicados com voto confirmado) — 9 = Recruta, faltam 1 para Bronze", async () => {
    renderPage();
    expect((await screen.findByTestId("level-name")).textContent).toBe("Recruta");
    expect(screen.getByTestId("level-count").textContent).toContain('"count":9,"total":10');
    expect(screen.getByTestId("level-missing").textContent).toContain('"count":1,"level":"Bronze"');
    expect(screen.getByTestId("stat-confirmed").textContent).toContain("9");
  });

  it("3 números: convidados (um por amigo), votos confirmados e % que votou", async () => {
    state.disputa = { top: [], me: { pos: 1, indicados: 1 }, leader_n: 1, leader_days: 0 };
    state.referrals = [
      { indicado_id: "a", nome: "A", voto_created_at: new Date().toISOString() },
      { indicado_id: "a", nome: "A", voto_created_at: new Date().toISOString() },
      { indicado_id: "b", nome: "B", voto_created_at: null },
    ];
    renderPage();
    expect((await screen.findByTestId("stat-invited")).textContent).toContain("2");
    expect(screen.getByTestId("stat-confirmed").textContent).toContain("1");
    expect(screen.getByTestId("stat-rate").textContent).toContain("50%");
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
    expect(screen.getByTestId("contest-empty").textContent).toContain("ambassador_page.ranking_empty_title");
    expect(screen.getByTestId("my-standing").textContent).toContain("ambassador_page.missing");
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

  it("cada embaixador aparece com o time do coração", async () => {
    renderPage();
    const clubs = await screen.findAllByTestId("contest-club");
    expect(clubs[0].textContent).toBe("Vila Nova · Goiânia");
    expect(clubs[3].textContent).toBe("Vila Nova");
  });

  it("o dono do app não concorre: não vê o quadro 'sua posição', mas continua com a contagem dele", async () => {
    userCtx.user.email = "betoborelli9@gmail.com";
    state.disputa = { top: top5.filter((s) => !s.is_me), me: { pos: null, indicados: 35 }, leader_n: 15, leader_days: 1 };
    renderPage();
    await screen.findByTestId("disputa");
    expect(screen.queryByTestId("my-standing")).toBeNull();
    expect(screen.getByTestId("stat-confirmed").textContent).toContain("35");
    userCtx.user.email = "fan@exemplo.com";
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

  it("convite: escolhendo 'mesmo time' o texto passa a citar o clube; voltando, é neutro de novo", async () => {
    renderPage();
    const wa = await screen.findByTestId("share-whatsapp");
    fireEvent.click(screen.getByTestId("invite-kind-club"));
    const sent = decodeURIComponent(wa.getAttribute("href")!);
    expect(sent).toContain("invite_share.club");
    expect(sent).toContain("Vila Nova");
    fireEvent.click(screen.getByTestId("invite-kind-neutral"));
    const back = decodeURIComponent(wa.getAttribute("href")!);
    expect(back).toContain("invite_share.neutral");
    expect(back).not.toContain("Vila Nova");
  });

  it("compartilhar: WhatsApp e Telegram com a mensagem pronta, Stories e mais opções; cada clique fica registrado", async () => {
    shares.length = 0;
    renderPage();
    const wa = await screen.findByTestId("share-whatsapp");
    expect(wa.getAttribute("href")).toContain("https://wa.me/?text=");
    // padrão = neutro (nunca cita o clube sem o torcedor escolher) e o link vai embaixo
    const sent = decodeURIComponent(wa.getAttribute("href")!);
    expect(sent).toContain("invite_share.neutral");
    expect(sent).not.toContain("invite_share.club");
    expect(sent.trimEnd().endsWith("https://heartclubapp.com/convite?ref=ABC123")).toBe(true);
    expect(screen.getByTestId("share-telegram").getAttribute("href")).toContain("https://t.me/share/url?url=");
    expect(screen.getByTestId("share-stories")).toBeTruthy();
    fireEvent.click(wa);
    fireEvent.click(screen.getByTestId("share-telegram"));
    expect(shares).toEqual(["whatsapp", "telegram"]);
  });

  it("avisos no WhatsApp: desligado até o dono decidir (a versão dele não pede telefone no Embaixador)", async () => {
    sessionStorage.clear();
    renderPage();
    await screen.findByTestId("disputa");
    expect(screen.queryByTestId("wa-alerts")).toBeNull();
  });
});
