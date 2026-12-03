// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";

// "Quem manda no mundo?": o time mais votado de cada lugar. Só leitura (função do banco get_dominant_clubs).
const calls: { level: string; filter: string | null }[] = [];
let showNumbers = false;
let failRpc = false;
let emptyWorld = false;

const world = [
  { region: "Brazil", club: "Vila Nova", votes: 22, total: 104 },
  { region: "Brazil", club: "Flamengo", votes: 12, total: 104 },
  { region: "Brazil", club: "Rio Verde", votes: 12, total: 104 },
  { region: "Reino Unido", club: "Goias", votes: 1, total: 2 },
  { region: "Reino Unido", club: "Vila Nova", votes: 1, total: 2 },
  { region: "Espanha", club: "Barcelona", votes: 1, total: 1 },
];
const states = [
  { region: "Goiás", club: "Vila Nova", votes: 20, total: 60 },
  { region: "Goiás", club: "Atletico Goianiense", votes: 11, total: 60 },
  { region: "São Paulo", club: "Corinthians", votes: 5, total: 12 },
];
const cities = [{ region: "Goiânia", club: "Vila Nova", votes: 15, total: 30 }];

vi.mock("@/hooks/useTranslationApp", () => ({
  useTranslationApp: () => ({ t: (k: string, o?: any) => (o ? `${k}${o.place ? `:${o.place}` : o.club ? `:${o.club}` : o.n !== undefined ? `:${o.n}` : ""}` : k), language: "pt" }),
}));
vi.mock("@/hooks/useVoteNumbers", () => ({ useVoteNumbers: () => showNumbers }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: ({ alt }: any) => <span data-testid="crest">{alt}</span> }));
vi.mock("react-simple-maps", () => ({
  ComposableMap: ({ children }: any) => <svg data-testid="svg-map">{children}</svg>,
  Geographies: ({ children }: any) => <g>{children({ geographies: [], path: { centroid: () => [0, 0] } })}</g>,
  Geography: ({ children }: any) => <path>{children}</path>,
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (_fn: string, a: any) => {
      calls.push({ level: a.p_level, filter: a.p_filter });
      if (failRpc) return Promise.resolve({ data: null, error: { message: "x" } });
      const data = a.p_level === "country" ? (emptyWorld ? [] : world) : a.p_level === "state" ? states : a.p_level === "city" ? cities : [];
      return Promise.resolve({ data, error: null });
    },
    from: () => ({ select: () => ({ in: () => Promise.resolve({ data: [], error: null }) }) }),
  },
}));

import QuemManda from "./QuemManda";

const setup = (props: any = {}) => {
  const onClose = vi.fn();
  const onPickClub = vi.fn();
  render(<QuemManda onClose={onClose} onPickClub={onPickClub} heartClubName="Vila Nova" {...props} />);
  return { onClose, onPickClub };
};

describe("QuemManda", () => {
  beforeEach(() => {
    calls.length = 0;
    showNumbers = false;
    failRpc = false;
    emptyWorld = false;
  });

  it("abre no mundo: o time que mais manda aparece em destaque, com coroa, em % (sem número de votos)", async () => {
    setup();
    const hero = await screen.findByTestId("qm-hero");
    expect(within(hero).getByTestId("qm-hero-Vila Nova")).toBeTruthy();
    // 23 de 109 votos → 21%
    expect(hero.textContent).toContain("21%");
    expect(hero.textContent).not.toContain("quem_manda.votes_word");
    expect(hero.textContent).toContain("👑");
    expect(calls[0]).toEqual({ level: "country", filter: null });
  });

  it("admin/master (ou censo > 10.000) vê também a quantidade de votos", async () => {
    showNumbers = true;
    setup();
    const hero = await screen.findByTestId("qm-hero");
    expect(hero.textContent).toContain("quem_manda.votes_word");
  });

  it("mostra os continentes, o maior primeiro (América do Sul), e o mapa", async () => {
    setup();
    const tiles = await screen.findAllByTestId("qm-tile");
    expect(tiles[0].textContent).toContain("quem_manda.continent_south_america");
    expect(tiles[1].textContent).toContain("quem_manda.continent_europe");
    expect(screen.getByTestId("qm-map")).toBeTruthy();
  });

  it("desce: continente → país → estado → cidade, buscando cada nível no banco", async () => {
    setup();
    fireEvent.click((await screen.findAllByTestId("qm-tile-open"))[0]); // América do Sul
    fireEvent.click((await screen.findAllByTestId("qm-tile-open"))[0]); // Brasil
    await waitFor(() => expect(calls.some((c) => c.level === "state" && c.filter === "Brazil")).toBe(true));
    const stateTiles = await screen.findAllByTestId("qm-tile");
    expect(stateTiles.map((t) => t.textContent).join("|")).toContain("Goiás");
    fireEvent.click(within(stateTiles[0]).getByTestId("qm-tile-open"));
    await waitFor(() => expect(calls.some((c) => c.level === "city" && c.filter === "Goiás")).toBe(true));
    const cityTiles = await screen.findAllByTestId("qm-tile");
    expect(cityTiles[0].textContent).toContain("Goiânia");
    // caminho (migalhas): Mundo › América do Sul › Brasil › Goiás
    expect(screen.getByTestId("qm-crumbs").textContent).toContain("Goiás");
  });

  it("voltar pelo caminho (clicar em Mundo) leva de volta aos continentes", async () => {
    setup();
    fireEvent.click((await screen.findAllByTestId("qm-tile-open"))[0]);
    await screen.findAllByTestId("qm-tile");
    fireEvent.click(within(screen.getByTestId("qm-crumbs")).getByText(/quem_manda.world/));
    await waitFor(() => expect(screen.getAllByTestId("qm-tile")[0].textContent).toContain("continent_south_america"));
  });

  it("empate no topo é mostrado como empate (Reino Unido: Goiás × Vila Nova)", async () => {
    setup();
    const tiles = await screen.findAllByTestId("qm-tile");
    const europe = tiles.find((t) => t.textContent?.includes("continent_europe"))!;
    fireEvent.click(within(europe).getByTestId("qm-tile-open"));
    const uk = (await screen.findAllByTestId("qm-tile")).find((t) => t.textContent?.includes("Reino Unido"))!;
    expect(uk.textContent).toContain("quem_manda.tie");
    expect(uk.textContent).toContain("×");
  });

  it("lugar com poucos votos mostra 'bandeira fincada' e não '100%'", async () => {
    setup();
    const europe = (await screen.findAllByTestId("qm-tile")).find((t) => t.textContent?.includes("continent_europe"))!;
    fireEvent.click(within(europe).getByTestId("qm-tile-open"));
    const spain = (await screen.findAllByTestId("qm-tile")).find((t) => t.textContent?.includes("Espanha"))!;
    expect(spain.textContent).toContain("quem_manda.flag");
    expect(spain.textContent).not.toContain("100%");
  });

  it("tocar num escudo abre o mapa de calor daquele time", async () => {
    const { onPickClub } = setup();
    const hero = await screen.findByTestId("qm-hero");
    fireEvent.click(within(hero).getByTestId("qm-hero-Vila Nova"));
    expect(onPickClub).toHaveBeenCalledWith("Vila Nova");
  });

  it("botão voltar fecha a tela", async () => {
    const { onClose } = setup();
    fireEvent.click(await screen.findByTestId("qm-close"));
    expect(onClose).toHaveBeenCalled();
  });

  it("sem nenhum voto: convida a fincar a bandeira (não quebra)", async () => {
    emptyWorld = true;
    setup();
    expect(await screen.findByTestId("qm-empty")).toBeTruthy();
    expect(screen.queryByTestId("qm-hero")).toBeNull();
  });

  it("se o banco falhar, mostra aviso em vez de tela quebrada", async () => {
    failRpc = true;
    setup();
    expect(await screen.findByTestId("qm-error")).toBeTruthy();
  });
});
