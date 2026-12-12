// @vitest-environment jsdom
import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import pt from "@/locales/pt.json";

vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({
    t: (k: string) => k.split(".").reduce((o: any, p) => o?.[p], pt as any) ?? k,
  }),
}));
let profile: any = { codigo_indicacao: "HC4X9K" };
vi.mock("@/contexts/UserContext", () => ({ useUser: () => ({ profile }) }));

import ShareTropaModal from "./ShareTropaModal";

describe("ShareTropaModal — convite genérico e link curto", () => {
  beforeEach(() => {
    profile = { codigo_indicacao: "HC4X9K" };
  });

  it("WhatsApp: texto genérico + link curto com o código de convite", () => {
    const open = vi.fn();
    vi.stubGlobal("open", open);
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="9f0c2b1e-aaaa-bbbb-cccc-1234567890ab" />);
    fireEvent.click(screen.getByText("WhatsApp"));
    const url = decodeURIComponent(open.mock.calls[0][0] as string);
    expect(url).toContain("https://wa.me/?text=");
    expect(url).toContain("Você foi convidado para o Heart Club");
    expect(url).toContain("Vote no seu time e mostre a força da sua torcida");
    expect(url.trimEnd().endsWith("https://heartclubapp.com/convite?ref=HC4X9K")).toBe(true);
    expect(url).not.toMatch(/nosso time|9f0c2b1e|prêmio/i);
  });

  it("sem código de convite no perfil: usa o que veio de fora", () => {
    profile = null;
    const open = vi.fn();
    vi.stubGlobal("open", open);
    render(<ShareTropaModal open onOpenChange={() => {}} refCode="ABC123" />);
    fireEvent.click(screen.getByText("WhatsApp"));
    expect(decodeURIComponent(open.mock.calls[0][0] as string).trimEnd().endsWith("convite?ref=ABC123")).toBe(true);
  });
});
