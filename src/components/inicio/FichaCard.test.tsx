// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}:${JSON.stringify(o)}` : k), language: "pt-BR" }) }));

import { FichaCard } from "./FichaCard";

const info = { colors: ["#E30613", "#FFFFFF"], nickname: "Tigrão", city: "Goiânia", founded: 1943, stadium: "Estádio OBA", stadiumCapacity: 11788, hasWomenTeam: true, loaded: true };

describe("Início — Ficha do clube", () => {
  it("mostra cores, apelido, fundação, cidade, estádio com capacidade, competições e time feminino", () => {
    render(<FichaCard info={info} competitions={["Série B", "Goiano"]} />);
    expect(screen.getByTestId("inicio-ficha-colors").children).toHaveLength(2);
    expect(screen.getByTestId("inicio-ficha-apelido").textContent).toContain("Tigrão");
    expect(screen.getByTestId("inicio-ficha-fundacao").textContent).toContain("1943");
    expect(screen.getByTestId("inicio-ficha-cidade").textContent).toContain("Goiânia");
    expect(screen.getByTestId("inicio-ficha-estadio").textContent).toContain('Estádio OBA · ficha.seats:{"n":"11.788"}');
    expect(screen.getByTestId("inicio-ficha-competicoes").textContent).toBe("ficha.competitionsSérie B · Goiano");
    expect(screen.getByTestId("inicio-ficha-feminino").textContent).toContain("ficha.yes");
  });

  it("'Corrigir' só aparece quando há para onde corrigir (clube do coração)", () => {
    const onFix = vi.fn();
    const { rerender } = render(<FichaCard info={info} competitions={[]} />);
    expect(screen.queryByTestId("inicio-ficha-fix")).toBeNull();
    rerender(<FichaCard info={info} competitions={[]} onFix={onFix} />);
    fireEvent.click(screen.getByTestId("inicio-ficha-fix"));
    expect(onFix).toHaveBeenCalledTimes(1);
  });

  it("clube sem dados no cadastro convida a corrigir", () => {
    render(<FichaCard info={{ ...info, colors: [], nickname: null, city: null, founded: null, stadium: null, stadiumCapacity: null, hasWomenTeam: null }} competitions={[]} />);
    expect(screen.getByTestId("inicio-ficha").textContent).toContain("ficha.empty");
  });
});
