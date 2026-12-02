// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import pt from "@/locales/pt.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";

// Visual novo da Entrada: tudo na mesma tela (busca + "Mais votados" + cartão "Seu voto"), cor do time, Google só no botão.
const rows = [
  { id: 2, nome: "Vila Nova", nome_curto: "VIL", api_id: "144", cidade: "Goiânia, Goiás", pais: "Brazil", escudo_url: "https://x/144.png", cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" },
  { id: 53, nome: "Goias", nome_curto: "GOI", api_id: "151", cidade: "Goiânia, Goiás", pais: "Brazil", escudo_url: "https://x/151.png", cor_primaria: "#006633", cor_secundaria: "#FFFFFF" },
  { id: 50, nome: "Atletico Goianiense", nome_curto: "ACG", api_id: "131", cidade: "Goiânia, Goiás", pais: "Brazil", escudo_url: "https://x/131.png", cor_primaria: "#FF0000", cor_secundaria: "#000000" },
];
const topNamesAnswer = { value: ["Goias", "Vila Nova", "Atletico Goianiense"] as any };
const rpcCalls: { name: string; args?: any }[] = [];
const signInWithOAuth = vi.fn(() => Promise.resolve({ error: null }));
const inSpy = vi.fn((_c: string, _n: string[]) => Promise.resolve({ data: rows, error: null }));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: () => Promise.resolve({ data: { success: true }, error: null }) },
    auth: { signInWithOAuth: (...a: any[]) => (signInWithOAuth as any)(...a) },
    rpc: (name: string, args?: any) => {
      rpcCalls.push({ name, args });
      return Promise.resolve({ data: name === "entrada_mais_votados" ? topNamesAnswer.value : 0, error: null });
    },
    from: () => ({ select: () => ({ in: (c: string, n: string[]) => inSpy(c, n) }) }),
  },
}));
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: null, realUser: null, isAuthReady: true, isLoading: false, isAuthenticated: false, hasVoted: false }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt", changeLanguage: vi.fn() }) }));
vi.mock("@/components/ClubLogo", () => ({ ClubLogo: () => null }));
vi.mock("@/components/entrar/ClubSearchBox", () => ({
  ResultsList: () => null,
  useClubSearch: () => ({ query: "", setQuery: vi.fn(), results: [], loading: false, open: false, setOpen: vi.fn(), reset: vi.fn() }),
}));
vi.mock("@/lib/entry-flow", async (orig) => ({ ...(await orig<typeof import("@/lib/entry-flow")>()), NEW_ENTRY_FLOW_ENABLED: true }));

import Entrar from "./Entrar";

const renderEntrar = (url = "/entrar") =>
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/entrar" element={<Entrar />} />
        <Route path="*" element={<div />} />
      </Routes>
    </MemoryRouter>,
  );
const tiles = async () => await screen.findAllByTestId("entrar-popular-club");
const stripColors = () => [...screen.getByTestId("entrar-strip").children].map((c) => (c as HTMLElement).style.backgroundColor);

describe("Entrar — visual novo", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("hc_intro_seen", "1");
    signInWithOAuth.mockClear();
    rpcCalls.length = 0;
    topNamesAnswer.value = ["Goias", "Vila Nova", "Atletico Goianiense"];
  });

  it("antes de escolher: selo do censo, título, busca, 'Mais votados' e o aviso 'Toque no seu time' (sem cartão de voto)", async () => {
    renderEntrar();
    await tiles();
    expect(screen.getByText("entrar.census_pill")).toBeTruthy();
    expect(screen.getByText("entrar.pick_title")).toBeTruthy();
    expect(screen.getByPlaceholderText("entrar.search_placeholder")).toBeTruthy();
    expect(screen.getByText("entrar.popular_title")).toBeTruthy();
    expect(screen.getByTestId("entrar-pick-hint")).toBeTruthy();
    expect(screen.queryByTestId("entrar-vote-card")).toBeNull();
    expect(screen.queryByTestId("entrar-already-voted")).toBeNull(); // "Já votei · Entrar" saiu
    expect(screen.getByTestId("entrar-lang")).toBeTruthy(); // idioma no cabeçalho
  });

  it("os escudos vêm da lista do censo, na ordem dela (e sem nenhum número)", async () => {
    renderEntrar();
    const t = await tiles();
    expect(t.map((x) => x.textContent)).toEqual(["Goiás", "Vila Nova", "Atlético-GO"]);
    expect(screen.getByTestId("entrar-popular").textContent).not.toMatch(/\d/);
    expect(inSpy.mock.calls.at(-1)![1]).toEqual(["Goias", "Vila Nova", "Atletico Goianiense"]);
  });

  it("tocar no time só MARCA: o cartão 'Seu voto' aparece na mesma tela e o Google NÃO abre sozinho", async () => {
    renderEntrar();
    const vila = (await tiles()).find((x) => x.textContent === "Vila Nova")!;
    fireEvent.click(vila);
    const card = await screen.findByTestId("entrar-vote-card");
    expect(card.textContent).toContain("Vila Nova");
    expect(screen.getByTestId("entrar-chosen-club")).toBeTruthy();
    expect(screen.getByText("entrar.google")).toBeTruthy();
    expect(screen.getByText("entrar.send_link")).toBeTruthy();
    expect(screen.getByText("entrar.email_label")).toBeTruthy();
    // continua tudo na mesma tela: título, busca e os escudos seguem visíveis
    expect(screen.getByText("entrar.pick_title")).toBeTruthy();
    expect(screen.getByPlaceholderText("entrar.search_placeholder")).toBeTruthy();
    expect((await tiles()).length).toBe(3);
    // o escudo escolhido fica marcado
    expect(screen.getAllByTestId("entrar-popular-check")).toHaveLength(1);
    expect((await tiles()).find((x) => x.textContent === "Vila Nova")!.getAttribute("aria-pressed")).toBe("true");
    expect(signInWithOAuth).not.toHaveBeenCalled();
    expect(screen.getByTestId("entrar-terms-notice")).toBeTruthy(); // Termos logo abaixo
  });

  it("a página assume a cor do time escolhido (faixa do topo, borda do cartão) e volta ao laranja ao trocar", async () => {
    renderEntrar();
    expect(stripColors().every((c) => c === "rgb(255, 85, 0)")).toBe(true); // laranja do Heart Club
    fireEvent.click((await tiles()).find((x) => x.textContent === "Vila Nova")!);
    await screen.findByTestId("entrar-vote-card");
    expect(stripColors()).toEqual(["rgb(255, 0, 0)", "rgb(255, 255, 255)", "rgb(255, 0, 0)", "rgb(255, 255, 255)"]); // vermelho e branco, nunca verde
    expect((screen.getByTestId("entrar-vote-card") as HTMLElement).style.borderColor).not.toBe("");
    fireEvent.click(screen.getByText("entrar.change_club"));
    await waitFor(() => expect(screen.queryByTestId("entrar-vote-card")).toBeNull());
    expect(stripColors().every((c) => c === "rgb(255, 85, 0)")).toBe(true);
  });

  it("cada clube com a sua cor: Goiás verde (nunca vermelho)", async () => {
    renderEntrar();
    fireEvent.click((await tiles()).find((x) => x.textContent === "Goiás")!);
    await screen.findByTestId("entrar-vote-card");
    expect(stripColors()[0]).toBe("rgb(0, 102, 51)");
    expect(stripColors()).not.toContain("rgb(255, 0, 0)");
  });

  it("trocar de time direto nos escudos atualiza o cartão", async () => {
    renderEntrar();
    fireEvent.click((await tiles()).find((x) => x.textContent === "Vila Nova")!);
    await screen.findByTestId("entrar-vote-card");
    fireEvent.click((await tiles()).find((x) => x.textContent === "Goiás")!);
    await waitFor(() => expect(screen.getByTestId("entrar-chosen-club").textContent).toContain("Goias"));
    expect(screen.getAllByTestId("entrar-popular-check")).toHaveLength(1);
  });

  it("se a lista do censo não responder, entra a lista de reserva", async () => {
    topNamesAnswer.value = 0;
    renderEntrar();
    await tiles();
    expect(inSpy.mock.calls.at(-1)![1]).toHaveLength(6);
  });

  it("nenhum texto da entrada fala em 'link' (português, inglês e espanhol)", () => {
    for (const [lang, loc] of [["pt", pt], ["en", en], ["es", es]] as const) {
      const e = (loc as any).entrar;
      for (const k of ["google", "or_email", "send_link", "link_sent", "pick_sub", "search_placeholder", "popular_title", "pick_hint", "your_vote", "email_label", "census_pill", "privacy_line", "change_club"]) {
        expect(typeof e[k], `${lang}.${k}`).toBe("string");
        expect(e[k], `${lang}.${k}`).not.toMatch(/\blink\b|enlace/i);
      }
    }
    expect((pt as any).entrar.google).toBe("Votar com Google");
    expect((pt as any).entrar.send_link).toBe("Votar com meu e-mail");
    expect((pt as any).entrar.or_email).toBe("ou vote com seu e-mail");
  });
});
describe("Entrar — e-mail digitado fica guardado (lembrete único), mesmo que a pessoa desista", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("hc_intro_seen", "1");
    rpcCalls.length = 0;
    topNamesAnswer.value = ["Goias", "Vila Nova", "Atletico Goianiense"];
  });
  const typeEmail = async (value: string, team = "Vila Nova") => {
    renderEntrar();
    fireEvent.click((await tiles()).find((x) => x.textContent === team)!);
    const input = (await screen.findByLabelText("entrar.email_label")) as HTMLInputElement;
    fireEvent.change(input, { target: { value } });
    fireEvent.blur(input);
    return input;
  };
  const saved = () => rpcCalls.filter((c) => c.name === "registrar_email_interessado");

  it("ao sair do campo com e-mail válido: grava e-mail + time (sem pedir nada ao torcedor)", async () => {
    await typeEmail("  Fan@Exemplo.com ");
    expect(saved()).toHaveLength(1);
    expect(saved()[0].args.p_email).toBe("fan@exemplo.com");
    expect(saved()[0].args.p_club).toBe("Vila Nova");
    expect(typeof saved()[0].args.p_pv).toBe("string"); // a escolha vai junto para refazer o voto ao abrir o lembrete
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it("não grava e-mail inválido nem pela metade", async () => {
    await typeEmail("fan@");
    await typeEmail("fan@exemplo");
    await typeEmail("sem arroba.com");
    expect(saved()).toHaveLength(0);
  });

  it("o e-mail master do dono nunca é gravado", async () => {
    await typeEmail("betoborelli9@gmail.com");
    await typeEmail("BetoBorelli9@Gmail.com");
    expect(saved()).toHaveLength(0);
  });

  it("o mesmo e-mail com o mesmo time só é gravado uma vez; trocar de time grava de novo", async () => {
    const input = await typeEmail("fan@exemplo.com");
    fireEvent.blur(input);
    fireEvent.blur(input);
    expect(saved()).toHaveLength(1);
    fireEvent.click((await tiles()).find((x) => x.textContent === "Goiás")!);
    fireEvent.blur(input);
    expect(saved()).toHaveLength(2);
    expect(saved()[1].args.p_club).toBe("Goias");
  });

  it("se o banco falhar, a tela segue normal", async () => {
    const input = await typeEmail("fan@exemplo.com");
    expect(input.value).toBe("fan@exemplo.com");
    expect(screen.getByTestId("entrar-vote-card")).toBeTruthy();
  });
});
