import { describe, it, expect, beforeEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";
import "@/i18n";
import { SeguirInstagram, INSTAGRAM_URL } from "./SeguirInstagram";

describe("SeguirInstagram", () => {
  beforeEach(() => {
    cleanup();
    localStorage.clear();
    Object.defineProperty(navigator, "share", { value: undefined, configurable: true });
  });

  it("mostra o convite com o link certo, abrindo em outra aba", () => {
    render(<SeguirInstagram />);
    const cta = screen.getByTestId("seguir-instagram-cta") as HTMLAnchorElement;
    expect(cta.href).toBe(INSTAGRAM_URL);
    expect(INSTAGRAM_URL).toBe("https://www.instagram.com/heartclubapp/");
    expect(cta.target).toBe("_blank");
    expect(cta.rel).toContain("noopener");
    expect(screen.getByText("@heartclubapp")).toBeTruthy();
  });

  it("depois de tocar em Seguir, no mesmo lugar aparece o Chame um amigo, também nas próximas visitas", async () => {
    render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("seguir-instagram-cta"));
    await screen.findByTestId("chamar-instagram");
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
    cleanup();
    render(<SeguirInstagram />);
    expect(screen.getByTestId("chamar-instagram")).toBeTruthy();
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
  });

  it("Convidar manda o link do perfil pelo compartilhamento do celular", async () => {
    localStorage.setItem("hc_instagram_seguiu", "1");
    const share = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "share", { value: share, configurable: true });
    render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("chamar-instagram-cta"));
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1));
    expect(share.mock.calls[0][0].text).toContain(INSTAGRAM_URL);
  });

  it("sem compartilhamento no aparelho, Convidar abre o WhatsApp com o link", () => {
    localStorage.setItem("hc_instagram_seguiu", "1");
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("chamar-instagram-cta"));
    expect(String(open.mock.calls[0][0])).toContain("https://wa.me/?text=");
    expect(decodeURIComponent(String(open.mock.calls[0][0]))).toContain(INSTAGRAM_URL);
    open.mockRestore();
  });

  it("fechar o convite de amigo esconde os dois", () => {
    localStorage.setItem("hc_instagram_seguiu", "1");
    render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("seguir-instagram-close"));
    cleanup();
    render(<SeguirInstagram />);
    expect(screen.queryByTestId("chamar-instagram")).toBeNull();
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
  });

  it("fechar esconde o convite por 30 dias, depois volta", () => {
    const { unmount } = render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("seguir-instagram-close"));
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
    unmount();
    render(<SeguirInstagram />);
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
    localStorage.setItem("hc_instagram_dispensado", String(Date.now() - 31 * 24 * 60 * 60 * 1000));
    const again = render(<SeguirInstagram />);
    expect(again.getAllByTestId("seguir-instagram").length).toBeGreaterThan(0);
  });
});
