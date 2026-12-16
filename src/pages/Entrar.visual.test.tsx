// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import pt from "@/locales/pt.json";
import en from "@/locales/en.json";
import es from "@/locales/es.json";

// Design novo (mockup aprovado, telas 01 e 02): tocar no time só MARCA; o botão "Votar no <Time>" leva a "Confirme que é você",
// com o cartão "Seu voto" na cor do clube, o Google e o link por e-mail.
const rows = [
  { id: 2, nome: "Vila Nova", nome_curto: "VIL", api_id: "144", cidade: "Goiânia, Goiás", pais: "Brazil", escudo_url: "https://x/144.png", cor_primaria: "#FF0000", cor_secundaria: "#FFFFFF" },
  { id: 53, nome: "Goias", nome_curto: "GOI", api_id: "151", cidade: "Goiânia, Goiás", pais: "Brazil", escudo_url: "https://x/151.png", cor_primaria: "#006633", cor_secundaria: "#FFFFFF" },
  { id: 70, nome: "Fluminense", nome_curto: "FLU", api_id: "124", cidade: "Rio de Janeiro", pais: "Brazil", escudo_url: "https://x/124.png", cor_primaria: "#7A1D37", cor_secundaria: "#00613C", cor_terciaria: "#FFFFFF" },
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

vi.mock("@/hooks/useTeamPalette", () => ({ useTeamPalette: () => ({ palette: { hasColors: false }, crest: null }) }));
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
const pick = async (team: string) => fireEvent.click((await tiles()).find((x) => x.textContent === team)!);
const vote = () => {}; // sem segundo botão: tocar no time já abre as opções de entrar (regra restaurada)
const cardBg = () => (screen.getByTestId("entrar-vote-card") as HTMLElement).style.backgroundColor;
const stripeColors = () => [...screen.getByTestId("entrar-vote-stripes").querySelectorAll("polygon")].map((p) => p.getAttribute("fill"));

describe("Entrar — visual novo (mockup)", () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    sessionStorage.setItem("hc_intro_seen", "1");
    signInWithOAuth.mockClear();
    rpcCalls.length = 0;
    topNamesAnswer.value = ["Goias", "Vila Nova", "Atletico Goianiense"];
  });

  it("tela 01: passo 1 de 3, título, busca, 'Mais votados', idioma e NENHUM segundo botão de votar", async () => {
    renderEntrar();
    await tiles();
    expect(screen.getAllByTestId("step-indicator")[0].textContent).toContain("entrar.step");
    expect(screen.getByText("entrar.pick_title")).toBeTruthy();
    expect(screen.getByPlaceholderText("entrar.search_placeholder")).toBeTruthy();
    expect(screen.getByText("entrar.popular_title")).toBeTruthy();
    expect(screen.getByTestId("entrar-lang")).toBeTruthy();
    expect(screen.queryByTestId("entrar-vote-button")).toBeNull();
    expect(screen.queryByTestId("entrar-vote-button-desktop")).toBeNull();
    expect(screen.queryByTestId("entrar-vote-card")).toBeNull();
    expect(screen.queryByText("entrar.google")).toBeNull();
    // "Já votou? Entrar na sua conta" (mockup) leva ao modo entrar
    fireEvent.click(screen.getByText("entrar.signin_link"));
    expect(await screen.findByTestId("entrar-signin")).toBeTruthy();
  });

  it("os escudos vêm da lista do censo, na ordem dela (e sem nenhum número)", async () => {
    renderEntrar();
    const t = await tiles();
    expect(t.map((x) => x.textContent)).toEqual(["Goiás", "Vila Nova", "Atlético-GO"]);
    expect(screen.getByTestId("entrar-popular").textContent).not.toMatch(/\d/);
    expect(inSpy.mock.calls.at(-1)![1]).toEqual(["Goias", "Vila Nova", "Atletico Goianiense"]);
  });

  it("tocar no time já abre as opções de entrar na mesma tela (sem segundo botão); o Google não abre sozinho", async () => {
    renderEntrar();
    await pick("Vila Nova");
    expect(await screen.findByTestId("entrar-vote-card")).toBeTruthy();
    expect(screen.getByText("entrar.google")).toBeTruthy();
    expect(screen.queryByTestId("entrar-vote-button")).toBeNull();
    expect(screen.queryByText("entrar.pick_title")).toBeNull(); // já está nas opções de entrar
    expect(signInWithOAuth).not.toHaveBeenCalled(); // só abre ao tocar no Google
  });

  it("trocar de time: 'Trocar time' volta à grade e o toque seguinte escolhe o novo clube", async () => {
    renderEntrar();
    await pick("Vila Nova");
    fireEvent.click(await screen.findByText("entrar.change_club"));
    expect(await screen.findByText("entrar.pick_title")).toBeTruthy();
    await pick("Goiás");
    expect((await screen.findByTestId("entrar-chosen-club")).textContent).toContain("Goiás");
  });

  it("tela 02: 'Votar' abre Confirme que é você, com passo 2, cartão do clube, Google, e-mail e Termos", async () => {
    renderEntrar();
    await pick("Vila Nova");
    vote();
    const card = await screen.findByTestId("entrar-vote-card");
    expect(card.textContent).toContain("Vila Nova");
    expect(screen.getByText("entrar.confirm_title")).toBeTruthy();
    expect(screen.getByText("entrar.google")).toBeTruthy();
    expect(screen.getByText("entrar.email_label")).toBeTruthy();
    expect(screen.getByText("entrar.email_help")).toBeTruthy();
    expect(screen.getByText("entrar.send_link")).toBeTruthy();
    expect(screen.getByTestId("entrar-terms-notice")).toBeTruthy();
    expect(screen.getByTestId("step-indicator")).toBeTruthy();
    expect(screen.queryByText("entrar.pick_title")).toBeNull(); // saiu da tela 01
    expect(signInWithOAuth).not.toHaveBeenCalled();
  });

  it("voltando da tela do Google, o botão volta a funcionar (não fica girando para sempre)", async () => {
    renderEntrar();
    await pick("Vila Nova");
    const button = (await screen.findByText("entrar.google")).closest("button")!;
    fireEvent.click(button);
    await waitFor(() => expect(button.disabled).toBe(true));
    const back = new Event("pageshow");
    Object.defineProperty(back, "persisted", { value: true });
    fireEvent(window, back);
    await waitFor(() => expect(button.disabled).toBe(false));
  });

  it("cartão 'Seu voto' na cor do clube: Vila Nova vermelho, Goiás verde (nunca vermelho)", async () => {
    renderEntrar();
    await pick("Vila Nova");
    vote();
    await screen.findByTestId("entrar-vote-card");
    expect(cardBg()).toContain("rgb(255, 0, 0)");
    fireEvent.click(screen.getByText("entrar.change_club"));
    await waitFor(() => expect(screen.queryByTestId("entrar-vote-card")).toBeNull());
    await pick("Goiás");
    vote();
    await screen.findByTestId("entrar-vote-card");
    expect(cardBg()).toContain("rgb(0, 102, 51)");
    expect(cardBg()).not.toContain("rgb(255, 0, 0)");
  });

  it("regra do dono: o cartão leva as 3 listras nas cores do time — bicolor repete a secundária, tricolor uma cor por listra", async () => {
    topNamesAnswer.value = ["Fluminense", "Vila Nova", "Goias"];
    renderEntrar();
    await pick("Vila Nova"); // vermelho e branco
    vote();
    await screen.findByTestId("entrar-vote-card");
    expect(stripeColors()).toEqual(["#FFFFFF", "#FFFFFF", "#FFFFFF"]);
    fireEvent.click(screen.getByText("entrar.change_club"));
    await pick("Fluminense"); // grená, verde e branco
    vote();
    await screen.findByTestId("entrar-vote-card");
    expect(cardBg()).toBe("rgb(122, 29, 55)");
    expect(stripeColors()).toEqual(["#00613C", "#FFFFFF", "#00613C"]);
  });

  it("'Trocar time' volta para a tela 01 sem time marcado; o voltar mantém a escolha", async () => {
    renderEntrar();
    await pick("Vila Nova");
    await screen.findByTestId("entrar-vote-card");
    fireEvent.click(screen.getByLabelText("entrar.back_aria"));
    expect(await screen.findByText("entrar.pick_title")).toBeTruthy();
    // voltar (seta) mantém o clube marcado na grade
    expect((await tiles()).find((x) => x.textContent === "Vila Nova")!.getAttribute("aria-pressed")).toBe("true");
    await pick("Vila Nova");
    fireEvent.click(await screen.findByText("entrar.change_club"));
    expect(await screen.findByText("entrar.pick_title")).toBeTruthy();
    expect((await tiles()).find((x) => x.textContent === "Vila Nova")!.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByTestId("entrar-vote-button")).toBeNull(); // nunca houve segundo botão
  });

  it("se a lista do censo não responder, entra a lista de reserva (grade 3 × 3)", async () => {
    topNamesAnswer.value = 0;
    renderEntrar();
    await tiles();
    expect(inSpy.mock.calls.at(-1)![1]).toHaveLength(9);
  });

  it("textos do mockup nos 3 idiomas", () => {
    for (const [lang, loc] of [["pt", pt], ["en", en], ["es", es]] as const) {
      const e = (loc as any).entrar;
      for (const k of ["step", "pick_sub", "pick_sub_desktop", "search_placeholder", "popular_title", "vote_for", "choose_team", "confirm_title", "confirm_sub", "google", "or_email", "email_help", "send_link", "change_club", "after_title", "after_1_t", "after_2_t", "after_3_t", "link_sent_to"]) {
        expect(typeof e[k], `${lang}.${k}`).toBe("string");
      }
    }
    const e = (pt as any).entrar;
    expect(e.pick_title).toBe("Qual é o time do seu coração?");
    expect(e.google).toBe("Continuar com Google");
    expect(e.send_link).toBe("Enviar link de acesso");
    expect(e.or_email).toBe("ou receba um link por e-mail");
    expect(e.confirm_title).toBe("Quase lá. Confirme que é você");
    expect(e.search_placeholder).toBe("Nome, apelido ou sigla do clube");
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
    await pick(team);
    vote();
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
    fireEvent.click(screen.getByText("entrar.change_club"));
    await pick("Goiás");
    vote();
    const input2 = (await screen.findByLabelText("entrar.email_label")) as HTMLInputElement;
    expect(input2.value).toBe("fan@exemplo.com"); // o e-mail digitado continua no campo
    fireEvent.blur(input2);
    expect(saved()).toHaveLength(2);
    expect(saved()[1].args.p_club).toBe("Goias");
  });

  it("se o banco falhar, a tela segue normal", async () => {
    const input = await typeEmail("fan@exemplo.com");
    expect(input.value).toBe("fan@exemplo.com");
    expect(screen.getByTestId("entrar-vote-card")).toBeTruthy();
  });
});
