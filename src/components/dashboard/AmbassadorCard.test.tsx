// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import i18next from "i18next";
import pt from "@/locales/pt.json";

// Cartão do Embaixador no painel: a mensagem compartilhada é a MESMA da página dos Embaixadores.
const state: { profile: any } = { profile: { nome_exibicao: "Beto Borelli", codigo_indicacao: "ABC123", clube_coracao: "Vila Nova" } };

vi.mock("@/contexts/UserContext", () => ({ useUser: () => ({ profile: state.profile }) }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useClubTheme", () => ({ useClubTheme: () => null }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => i18next.t(k, o) as string }),
}));

import AmbassadorSection from "./AmbassadorCard";

const sharedText = () => {
  const open = (window.open as any).mock.calls[0][0] as string;
  return decodeURIComponent(open.split("text=")[1]);
};

describe("AmbassadorCard — mensagem compartilhada", () => {
  afterEach(() => vi.restoreAllMocks());

  const setup = async () => {
    await i18next.init({ lng: "pt", resources: { pt: { translation: pt } }, interpolation: { escapeValue: false } });
    vi.spyOn(window, "open").mockImplementation(() => null);
  };

  it("com nome no perfil: 'PRIMEIRO NOME está te convidando a votar…' (sem clube) e o link do torcedor", async () => {
    await setup();
    render(<AmbassadorSection />);
    fireEvent.click(screen.getByText("WhatsApp"));
    expect(sharedText()).toBe(
      "🧡 Beto está te convidando a votar no Heart Club, o maior censo de torcidas do mundo!\n\nVote no time do seu coração e mostre a força da sua torcida. É grátis e leva menos de 1 minuto 👇\n\nhttps://heartclubapp.com/convite?ref=ABC123",
    );
    expect(sharedText()).not.toMatch(/Vila Nova/);
  });

  it("escolhendo 'mesmo time' o texto cita o clube do torcedor; o padrão nunca cita", async () => {
    await setup();
    render(<AmbassadorSection />);
    fireEvent.click(screen.getByTestId("invite-kind-club"));
    fireEvent.click(screen.getByText("WhatsApp"));
    expect(sharedText()).toContain("Ajude o Vila Nova a dominar a sua região");
    expect(sharedText().endsWith("https://heartclubapp.com/convite?ref=ABC123")).toBe(true);
  });

  it("sem nome no perfil: 'Um amigo está te convidando…', sem 'undefined'", async () => {
    await setup();
    state.profile = { nome_exibicao: "", codigo_indicacao: "ABC123" };
    render(<AmbassadorSection />);
    fireEvent.click(screen.getByText("WhatsApp"));
    const msg = sharedText();
    expect(msg.startsWith("🧡 Um amigo está te convidando a votar no Heart Club")).toBe(true);
    expect(msg).not.toMatch(/undefined|dominar o mapa/);
    state.profile = { nome_exibicao: "Beto Borelli", codigo_indicacao: "ABC123", clube_coracao: "Vila Nova" };
  });
});
