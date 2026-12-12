// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import Convite from "./Convite";

function Where() {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
}
const renderAt = (url: string) =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/convite" element={<Convite />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe("Convite — cai direto na porta de entrada", () => {
  beforeEach(() => localStorage.clear());

  it("vai para /entrar (sem passar por /splash) e leva o código de quem indicou", async () => {
    renderAt("/convite?ref=HC4X9K");
    expect((await screen.findByTestId("where")).textContent).toBe("/entrar?ref=HC4X9K");
    expect(localStorage.getItem("hc_ref_code")).toBe("HC4X9K");
  });

  it("sem código: vai para /entrar limpo", async () => {
    renderAt("/convite");
    expect((await screen.findByTestId("where")).textContent).toBe("/entrar");
    expect(localStorage.getItem("hc_ref_code")).toBeNull();
  });
});
