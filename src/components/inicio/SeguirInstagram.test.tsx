import { describe, it, expect, beforeEach } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import "@/i18n";
import { SeguirInstagram, INSTAGRAM_URL } from "./SeguirInstagram";

describe("SeguirInstagram", () => {
  beforeEach(() => localStorage.clear());

  it("mostra o convite com o link certo, abrindo em outra aba", () => {
    render(<SeguirInstagram />);
    const cta = screen.getByTestId("seguir-instagram-cta") as HTMLAnchorElement;
    expect(cta.href).toBe(INSTAGRAM_URL);
    expect(INSTAGRAM_URL).toBe("https://www.instagram.com/heartclubapp/");
    expect(cta.target).toBe("_blank");
    expect(cta.rel).toContain("noopener");
    expect(screen.getByText("@heartclubapp")).toBeTruthy();
  });

  it("tocar em Seguir esconde o convite e não volta neste aparelho", () => {
    const { unmount } = render(<SeguirInstagram />);
    fireEvent.click(screen.getByTestId("seguir-instagram-cta"));
    expect(screen.queryByTestId("seguir-instagram")).toBeNull();
    unmount();
    render(<SeguirInstagram />);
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
