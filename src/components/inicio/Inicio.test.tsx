// Início (tela 04 do mockup aprovado): regras das peças novas.
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string, o?: any) => (o?.count != null ? `${k}:${o.count}` : k), language: "pt-BR" }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { functions: { invoke: vi.fn() }, rpc: vi.fn(), from: () => ({ select: () => ({ in: async () => ({ data: [] }) }) }) },
}));

import { greetingKey } from "@/pages/Dashboard";
import { heroStats, InicioHero } from "./InicioHero";
import { teamPalette } from "@/lib/team-palette";
import { leadSentence } from "./RivaisCard";
import { radarRows, leagueTitle } from "./TabelaCard";
import { countdownParts, roundNumber } from "./ProximoJogoCard";
import { SeusClubes } from "./SeusClubes";
import { rankOf } from "@/hooks/useClubRank";
import { cityUF, stateUF } from "@/lib/display-names";

const t = (k: string) => k;

describe("saudação", () => {
  it("Bom dia até 12h, Boa tarde até 18h, Boa noite depois", () => {
    expect(greetingKey(8)).toBe("inicio.good_morning");
    expect(greetingKey(12)).toBe("inicio.good_afternoon");
    expect(greetingKey(17)).toBe("inicio.good_afternoon");
    expect(greetingKey(18)).toBe("inicio.good_evening");
  });
  it("cidade do torcedor com sigla do estado", () => {
    expect(cityUF("Aparecida de Goiânia", "Goiás")).toBe("Aparecida de Goiânia, GO");
    expect(cityUF("Goiânia", "go")).toBe("Goiânia, GO");
    expect(stateUF("")).toBe("");
  });
});

describe("números do hero (regra do dono: até 10.000 votos no censo, sem quantidade)", () => {
  it("liberado: votos no censo + posição global", () => {
    const s = heroStats({ t, showNumbers: true, votes: 23, total: 1000, rankGlobal: 1 });
    expect(s.map((x) => [x.value, x.label])).toEqual([
      ["23", "inicio.votes_census"],
      ["1º", "inicio.rank_global"],
    ]);
  });
  it("1 voto no singular", () => {
    expect(heroStats({ t, showNumbers: true, votes: 1, total: 10, rankGlobal: null })[0].label).toBe("inicio.votes_census_one");
  });
  it("escondido: a fatia em % no lugar da quantidade", () => {
    const s = heroStats({ t, showNumbers: false, votes: 23, total: 100, rankGlobal: 3 });
    expect(s.map((x) => x.value)).toEqual(["23%", "3º"]);
    expect(s.some((x) => x.value === "23")).toBe(false);
  });
  it("posição no ranking", () => {
    expect(rankOf([{ club: "Goias", votes: 12 }, { club: "Vila Nova", votes: 23 }].sort((a, b) => b.votes - a.votes), "Vila Nova")).toEqual({ position: 1, votes: 23, total: 35 });
    expect(rankOf([{ club: "Goiás", votes: 12 }], "Goias").position).toBe(1);
    expect(rankOf([], "X").position).toBeNull();
  });
  it("posição vem da contagem (linhas fora de ordem) e casa a variante canônica do nome", () => {
    const rows = [
      { club: "Goias", votes: 12 },
      { club: "Vila Nova", votes: 23 },
      { club: "Goiânia", votes: 3 },
    ];
    expect(rankOf(rows, "Vila Nova")).toEqual({ position: 1, votes: 23, total: 38 });
    expect(rankOf(rows, "Goiânia Esporte Clube")).toEqual({ position: 3, votes: 3, total: 38 });
  });
  it("clube além dos 200 primeiros também tem posição (o Dashboard busca todos os votados)", () => {
    const rows = Array.from({ length: 250 }, (_, i) => ({ club: `Clube ${i + 1}`, votes: 300 - i }));
    rows.push({ club: "Goiânia Esporte Clube", votes: 1 });
    const r = rankOf(rows, "Goiânia Esporte Clube");
    expect(r.votes).toBe(1);
    expect(r.position).toBe(251);
    expect(r.total).toBe(rows.reduce((a, x) => a + x.votes, 0));
  });
});

describe("De olho nos rivais: frase de vantagem", () => {
  const rows = (mine: number, a: number, b: number) => [
    { name: "Vila Nova", logo: null, votes: mine, mine: true },
    { name: "Goiás", logo: null, votes: a, mine: false },
    { name: "Atlético-GO", logo: null, votes: b, mine: false },
  ];
  it("com números: N votos à frente do MAIOR rival", () => {
    expect(leadSentence(rows(23, 12, 11), true)).toEqual({ key: "inicio.ahead_by", count: 11 });
    expect(leadSentence(rows(13, 12, 11), true)).toEqual({ key: "inicio.ahead_by_one" });
    expect(leadSentence(rows(5, 12, 11), true)).toEqual({ key: "inicio.behind_by", count: 7 });
    expect(leadSentence(rows(12, 12, 1), true)).toEqual({ key: "inicio.tied" });
  });
  it("sem números (censo abaixo de 10.000): só à frente / atrás", () => {
    expect(leadSentence(rows(23, 12, 11), false)).toEqual({ key: "inicio.ahead" });
    expect(leadSentence(rows(2, 12, 11), false)).toEqual({ key: "inicio.behind" });
  });
  it("sem rivais: sem frase", () => {
    expect(leadSentence([{ name: "X", logo: null, votes: 3, mine: true }], true)).toBeNull();
  });
});

describe("tabela do Início: só os times do radar", () => {
  const st = [
    { position: 1, name: "Goias", teamId: 10, points: 3, played: 1 },
    { position: 2, name: "Jataiense", teamId: 20, points: 1, played: 1 },
    { position: 3, name: "Vila Nova", teamId: 30, points: 1, played: 1 },
    { position: 4, name: "Atletico Goianiense", teamId: 40, points: 0, played: 1 },
    { position: 5, name: "Anápolis", teamId: 50, points: 0, played: 1 },
  ];
  it("clube, próximo adversário e rivais, na ordem da tabela, sem os outros", () => {
    const r = radarRows(st, { mine: { name: "Vila Nova", teamId: 30 }, opponent: { name: "Jataiense", teamId: 20 }, rivals: ["Goiás", "Atletico Goianiense", "Flamengo"] });
    expect(r.map((x) => [x.name, x.tag])).toEqual([
      ["Goias", "rival"],
      ["Jataiense", "opponent"],
      ["Vila Nova", "mine"],
      ["Atletico Goianiense", "rival"],
    ]);
  });
  it("adversário que também é rival não repete", () => {
    const r = radarRows(st, { mine: { name: "Vila Nova", teamId: 30 }, opponent: { name: "Goias", teamId: 10 }, rivals: ["Goias"] });
    expect(r.filter((x) => x.name === "Goias")).toHaveLength(1);
  });
  it("nome do campeonato sem o '- 1'", () => {
    expect(leagueTitle("Goiano - 1")).toBe("Goiano");
    expect(leagueTitle("Serie A")).toBe("Serie A");
  });
});

describe("próximo jogo", () => {
  it("contagem em dias, horas e minutos", () => {
    expect(countdownParts(((35 * 24 + 20) * 60 + 54) * 60_000)).toEqual({ d: 35, h: 20, m: 54 });
    expect(countdownParts(-5)).toEqual({ d: 0, h: 0, m: 0 });
  });
  it("número da rodada", () => {
    expect(roundNumber("Regular Season - 1")).toBe("1");
    expect(roundNumber("Rodada 12")).toBe("12");
    expect(roundNumber("Final")).toBeNull();
  });
});

describe("Seus clubes", () => {
  const at = (ui: JSX.Element) => render(<MemoryRouter>{ui}</MemoryRouter>);
  it("coração + simpatias + vaga 'Adicionar' enquanto houver vaga", () => {
    at(<SeusClubes heartName="Vila Nova" sympathies={["Palmeiras"]} canAdd />);
    expect(screen.getByTestId("club-heart").textContent).toContain("inicio.heart");
    expect(screen.getAllByTestId("club-sympathy")).toHaveLength(1);
    expect(screen.getByTestId("club-add")).toBeTruthy();
    expect(screen.getByText("inicio.slots_left_many:3")).toBeTruthy();
  });
  it("com 4 simpatias não há vaga para adicionar", () => {
    at(<SeusClubes heartName="Vila Nova" sympathies={["A", "B", "C", "D"]} canAdd />);
    expect(screen.queryByTestId("club-add")).toBeNull();
    expect(screen.getByText("inicio.slots_full")).toBeTruthy();
  });
  it("Master fora da simulação não adiciona simpatia", () => {
    at(<SeusClubes heartName="Vila Nova" sympathies={[]} canAdd={false} />);
    expect(screen.queryByTestId("club-add")).toBeNull();
  });
  it("tocar na simpatia troca o Início para ela (onSelect) e marca o clube escolhido", () => {
    const onSelect = vi.fn();
    at(<SeusClubes heartName="Vila Nova" sympathies={["Palmeiras"]} canAdd selected="Palmeiras" onSelect={onSelect} />);
    const symp = screen.getByTestId("club-sympathy");
    expect(symp.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("club-heart").getAttribute("aria-pressed")).toBe("false");
    fireEvent.click(symp);
    expect(onSelect).toHaveBeenCalledWith("Palmeiras", null);
  });
});

describe("cartão do clube no Início", () => {
  it("tocar em qualquer parte do cartão abre a Página do clube (um alvo só, com nome para leitor de tela)", () => {
    const onProfile = vi.fn();
    render(
      <InicioHero clubName="Vila Nova" palette={teamPalette({ cor_primaria: "#FF0000" })} crest={null} details={[]} stats={[]} loaded onProfile={onProfile} />,
    );
    const open = screen.getByTestId("inicio-hero-open");
    expect(open.getAttribute("aria-label")).toBe("inicio.club_profile: Vila Nova");
    fireEvent.click(open);
    expect(onProfile).toHaveBeenCalledTimes(1);
    // o botão "Perfil do clube" do computador continua e não vira uma 2ª parada no Tab
    expect(screen.getByTestId("inicio-hero-profile").getAttribute("tabindex")).toBe("-1");
    // sem onFix (clube em exibição não é o do coração): nenhum botão Corrigir
    expect(screen.queryByTestId("inicio-hero-fix")).toBeNull();
  });

  it("com onFix, 'Corrigir dados' aparece ao lado do Perfil, chama onFix e não abre o Perfil; detalhes trazem estádio, capacidade e feminino", () => {
    const onProfile = vi.fn();
    const onFix = vi.fn();
    render(
      <InicioHero clubName="Vila Nova" palette={teamPalette({ cor_primaria: "#FF0000" })} crest={null} details={["Tigrão", "Estádio OBA · 11.788 lugares", "Time feminino: Sim"]} stats={[]} loaded onProfile={onProfile} onFix={onFix} />,
    );
    expect(screen.getByTestId("inicio-hero-details").textContent).toContain("11.788 lugares");
    expect(screen.getByTestId("inicio-hero-details").textContent).toContain("Time feminino: Sim");
    fireEvent.click(screen.getByTestId("inicio-hero-fix"));
    expect(onFix).toHaveBeenCalledTimes(1);
    expect(onProfile).not.toHaveBeenCalled();
  });
});
