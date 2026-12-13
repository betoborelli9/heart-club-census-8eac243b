// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import pt from "@/locales/pt.json";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
// t de verdade do pt.json, com a troca de {{name}} e {{club}}
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({
    t: (k: string, o?: Record<string, string>) => {
      const raw = (k.split(".").reduce((x: any, p) => x?.[p], pt as any) as string) ?? k;
      return raw.replace(/\{\{(\w+)\}\}/g, (_, n) => o?.[n] ?? "");
    },
  }),
}));
let profile: any = { codigo_indicacao: "HC4X9K", nome_exibicao: "Beto Borelli" };
let club: string | null = "Vila Nova";
vi.mock("@/contexts/UserContext", () => ({ useUser: () => ({ profile }) }));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => ({ heartClubName: club }) }));

import ShareTropaModal from "./ShareTropaModal";

const sentToWhatsApp = () => {
  const open = vi.fn();
  vi.stubGlobal("open", open);
  fireEvent.click(screen.getByText("WhatsApp"));
  return decodeURIComponent(open.mock.calls[0][0] as string);
};

describe("ShareTropaModal — convite com o nome de quem convida, neutro por padrão", () => {
  beforeEach(() => {
    profile = { codigo_indicacao: "HC4X9K", nome_exibicao: "Beto Borelli" };
    club = "Vila Nova";
  });

  it("padrão: 'Beto está te convidando a votar…' SEM nome de clube, com o link curto no fim", () => {
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="9f0c2b1e-aaaa-bbbb-cccc-1234567890ab" />);
    const url = sentToWhatsApp();
    expect(url).toContain("https://wa.me/?text=");
    expect(url).toContain("Beto está te convidando a votar no Heart Club");
    expect(url).toContain("Vote no time do seu coração");
    expect(url).not.toMatch(/Vila Nova|Borelli|nosso time|9f0c2b1e|prêmio/i);
    expect(url.trimEnd().endsWith("https://heartclubapp.com/convite?ref=HC4X9K")).toBe(true);
  });

  it("escolhendo 'mesmo time': cita o clube; trocar de volta tira o clube", () => {
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="x" />);
    fireEvent.click(screen.getByTestId("invite-kind-club"));
    expect(screen.getByTestId("share-preview").textContent).toContain("Ajude o Vila Nova a dominar a sua região");
    const url = sentToWhatsApp();
    expect(url).toContain("Beto está te convidando a votar no Heart Club!");
    expect(url).toContain("Ajude o Vila Nova a dominar a sua região");
    expect(url.trimEnd().endsWith("convite?ref=HC4X9K")).toBe(true);
    fireEvent.click(screen.getByTestId("invite-kind-neutral"));
    expect(screen.getByTestId("share-preview").textContent).not.toContain("Vila Nova");
  });

  it("sem time do coração: só o neutro (sem a escolha)", () => {
    club = null;
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="x" />);
    expect(screen.queryByTestId("invite-kind-club")).toBeNull();
    expect(screen.getByTestId("share-preview").textContent).toContain("está te convidando a votar no Heart Club, o maior censo");
  });

  it("sem nome no perfil: 'Um amigo está te convidando…'; sem código no perfil: usa o que veio de fora", () => {
    profile = null;
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="ABC123" />);
    const url = sentToWhatsApp();
    expect(url).toContain("Um amigo está te convidando a votar");
    expect(url).not.toMatch(/undefined|\{\{/);
    expect(url.trimEnd().endsWith("convite?ref=ABC123")).toBe(true);
  });
});
