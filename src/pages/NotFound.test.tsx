// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import pt from "@/locales/pt.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k }) }));
import NotFound from "./NotFound";

describe("404", () => {
  it("leva ao início e tem textos nos 3 idiomas", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<MemoryRouter initialEntries={["/nao-existe"]}><NotFound /></MemoryRouter>);
    expect(screen.getByTestId("not-found-home").getAttribute("href")).toBe("/");
    for (const l of [pt, en, es] as any[]) for (const k of ["title", "desc", "home"]) expect(l.notfound[k]).toBeTruthy();
    expect((pt as any).notfound.title).toBe("Página não encontrada");
  });
});
