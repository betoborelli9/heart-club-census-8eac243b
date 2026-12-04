// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Termos e Privacidade (visual novo): o texto jurídico aparece inteiro e sem mudança; só a moldura mudou.
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt" }) }));

import LegalPage from "./LegalPage";
import { PRIVACY, TERMS } from "@/lib/legal-texts";

const renderDoc = (docs: any, other: "seePrivacy" | "seeTerms") =>
  render(
    <MemoryRouter>
      <LegalPage docs={docs} otherPath="/x" otherLabel={other} />
    </MemoryRouter>,
  );

describe("páginas jurídicas", () => {
  for (const [name, docs] of [["Termos", TERMS], ["Privacidade", PRIVACY]] as const) {
    it(`${name}: todo o texto aparece igual (título, data, seções, listas e parágrafos)`, () => {
      renderDoc(docs, "seePrivacy");
      const body = screen.getByTestId("legal-body").textContent || "";
      const d = docs.pt;
      expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(d.title);
      expect(screen.getByText(d.updated)).toBeTruthy();
      for (const p of d.intro ?? []) expect(body).toContain(p);
      for (const s of d.sections) {
        expect(body).toContain(s.h);
        for (const p of s.p ?? []) expect(body).toContain(p);
        for (const li of s.ul ?? []) expect(body).toContain(li);
      }
      expect(screen.getAllByTestId("legal-section").length).toBe(d.sections.length);
      // índice do computador com uma entrada por seção
      expect(screen.getByTestId("legal-index").querySelectorAll("button").length).toBe(d.sections.length);
    });
  }

  it("leva ao outro documento", () => {
    renderDoc(TERMS, "seePrivacy");
    expect(screen.getByTestId("legal-other").textContent).toContain("Ver a Política de Privacidade");
  });
});
