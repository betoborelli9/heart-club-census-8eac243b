// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";
import { useState } from "react";
import { readFileSync } from "node:fs";
import { censusSeen, censusStatus } from "@/lib/profile-completion";

const empty = { address_confirmed: false, data_nascimento: null, genero: null, profissao: null, escolaridade: null, telefone: null, terms_accepted_at: "x" } as any;
const st = { profile: { ...empty } as any, hasVoted: true, email: "fan@exemplo.com", fail: false, auth: true };
const saved: any[] = [];
let redraw = () => {};
const updateProfile = async (d: any) => {
  if (st.fail) return { error: new Error("rede") }; // o contexto DEVOLVE o erro, não lança
  saved.push(d);
  st.profile = { ...st.profile, ...d };
  redraw();
  return { error: null };
};
vi.mock("@/contexts/UserContext", () => ({
  useUser: () => ({ user: { id: "u1", email: st.email }, profile: st.profile, hasVoted: st.hasVoted, isAuthReady: true, isLoading: false, isAuthenticated: st.auth, simActive: false, updateProfile, refreshProfile: async () => redraw() }),
}));
vi.mock("@/contexts/ViewedClubContext", () => ({ useViewedClubOptional: () => ({ heartClubName: "CRAC" }) }));
const toast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ language: "pt", t: (k: string, o?: any) => k + (o?.percent !== undefined ? `:${o.percent}` : "") + (o?.city ? `:${o.city}` : "") + (o?.n ? `:${o.n}/${o.total}` : "") + (o?.name ? `:${o.name}` : "") + (o?.count ? `:${o.count}` : "") }) }));
const geo = { ip: null as any, fail: false };
vi.mock("@/lib/address", () => ({ detectCityByIp: async () => geo.ip }));
const achadas: any[] = [];
vi.mock("@/lib/probable-city", () => ({ saveProbableCity: async (id: string, g: any) => (achadas.push([id, g?.cidade ?? null]), true) }));
const passos: string[] = [];
vi.mock("@/lib/census-funnel", () => ({ trackCensus: (s: string, a: string) => passos.push(`${s}:${a}`) }));
// base do IBGE de verdade (o arquivo que vai para o site)
vi.stubGlobal("fetch", vi.fn(async (u: string) => (String(u).includes("municipios-ibge") ? new Response(readFileSync("public/data/municipios-ibge.json", "utf8")) : new Response("", { status: 404 }))));
const terr: any[] = [];
vi.mock("@/components/AddressModal", () => ({
  useTerritoryEngine: () => ({
    // Mapbox: "Paris" (França) e uma cidade brasileira, que tem de ser ignorada (o Brasil vem do IBGE)
    searchCities: async () => [{ text: "Paris", country: "França", state: "Paris", center: [2.3, 48.8] }, { text: "Anápolis", country: "Brasil", state: "Goiás", center: [0, 0] }],
    searchNeighborhoods: async () => [{ id: "b1", text: "Setor Bueno", place_name: "", center: [-49.2, -16.7] }, { id: "b2", text: "Centro", place_name: "", center: [-49.2, -16.6] }],
  }),
  toCityContext: (f: any) => ({ name: f.text, country: f.country, state: f.state, center: f.center }),
  saveTerritory: async (_id: string, hood: any, city: any) => {
    if (geo.fail) throw new Error("rede");
    terr.push([city.name, hood.text, city.country]);
    st.profile = { ...st.profile, address_confirmed: true, cidade: city.name, estado: city.state, pais: city.country, bairro: hood.text };
    redraw(); // como no modo teste: o perfil muda na hora e a pergunta não pode sumir antes do bairro
  },
}));

import CompletarPerfil from "./CompletarPerfil";
import CensusInviteCard from "@/components/dashboard/CensusInviteCard";

const Where = () => <div data-testid="where">{useLocation().pathname}</div>;
function App({ at }: { at: string }) {
  const [, set] = useState(0);
  redraw = () => set((n) => n + 1);
  return (
    <MemoryRouter initialEntries={[at]}>
      <Routes>
        <Route path="/completar-perfil" element={<CompletarPerfil />} />
        <Route path="/inicio" element={<CensusInviteCard />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>
  );
}
const open = (at = "/completar-perfil") => render(<App at={at} />);
const state = (s: string) => (screen.queryByTestId(`censo-${s}`) ? "aberto" : "fora");

describe("Complete o seu censo", () => {
  beforeEach(() => {
    Object.assign(st, { profile: { ...empty }, hasVoted: true, email: "fan@exemplo.com", fail: false, auth: true });
    Object.assign(geo, { ip: null, fail: false });
    terr.length = 0;
    saved.length = 0;
    passos.length = 0;
    toast.mockClear();
    localStorage.clear();
  });

  const pct = () => screen.getByTestId("censo-percent").textContent;
  const passo = () => screen.getByTestId("censo-passo").textContent;
  const click = (id: string) => fireEvent.click(screen.getByTestId(id));
  const type = (id: string, value: string) => fireEvent.change(screen.getByTestId(id), { target: { value } });

  it("conta: 5 etapas de 20%; WhatsApp e bairro nunca seguram o 'completo'", () => {
    expect(censusStatus(null).percent).toBe(0);
    expect(censusStatus({ ...empty, genero: "feminino" }).percent).toBe(0); // falta o ano: a etapa ainda não fechou
    expect(censusStatus({ address_confirmed: true, data_nascimento: "1990-01-01", genero: "feminino", profissao: "Gari", escolaridade: "medio" })).toMatchObject({ percent: 80, complete: true, hasPhone: false });
    expect(censusStatus({ ...empty, cidade: "Catalão" } as any).done.territorio).toBe(false); // cidade só detectada não vale
  });

  it("caminho inteiro: a barra sobe só depois de cada resposta e o 100% só depois do WhatsApp", async () => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: -16.6, lng: -49.2 };
    open();
    expect(pct()).toBe("censo.steps_percent:0");
    expect(passo()).toBe("censo.step:1/5");
    expect(screen.queryByTestId("censo-voltar")).toBeNull();
    fireEvent.click(await screen.findByTestId("censo-moro-sim"));
    expect(pct()).toBe("censo.steps_percent:0"); // falta o bairro
    click("censo-sem-bairro");
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(pct()).toBe("censo.steps_percent:20");
    expect(passo()).toBe("censo.step:2/5");

    fireEvent.click(screen.getByText("voting.female"));
    type("censo-ano", "1990");
    click("censo-salvar-nascimento_genero");
    await waitFor(() => expect(state("profissao")).toBe("aberto"));
    expect(saved[0]).toEqual({ data_nascimento: "1990-01-01", genero: "feminino" });
    expect(pct()).toBe("censo.steps_percent:40");

    type("censo-profissao-busca", "docente");
    fireEvent.click(screen.getByText("Professor(a)"));
    click("censo-salvar-profissao");
    await waitFor(() => expect(state("escolaridade")).toBe("aberto"));
    expect(saved[1]).toEqual({ profissao: "Professor(a)" });
    expect(pct()).toBe("censo.steps_percent:60");
    expect(passo()).toBe("censo.step:4/5");

    click("censo-esc-superior_completo"); // um toque responde e avança
    await waitFor(() => expect(state("whatsapp")).toBe("aberto"));
    expect(saved[2]).toEqual({ escolaridade: "superior_completo" });
    expect(pct()).toBe("censo.steps_percent:80");
    expect(passo()).toBe("censo.step:5/5 • censo.optional");
    expect(screen.getByText("censo.last_title")).toBeTruthy();
    expect(screen.queryByText("censo.done_title")).toBeNull();

    type("censo-telefone", "64999998888");
    click("censo-salvar-whatsapp");
    await waitFor(() => expect(screen.getByText("censo.done_title")).toBeTruthy());
    expect(pct()).toBe("censo.steps_percent:100");
    expect(saved[3]).toEqual({ telefone: "+5564999998888" });
    expect(passos).toEqual(["territorio:viu", "territorio:respondeu", "nascimento_genero:viu", "nascimento_genero:respondeu", "profissao:viu", "profissao:respondeu", "escolaridade:viu", "escolaridade:respondeu", "whatsapp:viu", "whatsapp:respondeu", "fim:viu"]);
  });

  it("Você mora em Goiânia? Sim → pede o bairro na mesma tela; cidade e bairro gravados", async () => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: -16.6, lng: -49.2 };
    open();
    expect(await screen.findByText("censo.territorio_ask:Goiânia")).toBeTruthy();
    click("censo-moro-sim");
    await waitFor(() => expect(terr).toEqual([["Goiânia", null, "Brasil"]])); // sair aqui não perde a cidade
    expect(state("territorio")).toBe("aberto");
    type("censo-bairro", "bueno");
    fireEvent.click(await screen.findByText("Setor Bueno"));
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(terr[1]).toEqual(["Goiânia", "Setor Bueno", "Brasil"]);
  });

  it.each(["anapolis", "Anápolis", "ANAPOLIS"])("Não → digitar %s acha Anápolis - GO, e o bairro pode ser digitado livre", async (txt) => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: null, lng: null };
    open();
    fireEvent.click(await screen.findByTestId("censo-moro-nao"));
    type("censo-cidade", txt);
    fireEvent.click(await screen.findByText("Anápolis - GO"));
    expect(screen.queryByText("Anápolis, Brasil")).toBeNull();
    type("censo-bairro", "Jardim Petrópolis");
    fireEvent.click(await screen.findByText("censo.territorio_use:Jardim Petrópolis"));
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(terr).toEqual([["Anápolis", null, "Brasil"], ["Anápolis", "Jardim Petrópolis", "Brasil"]]);
  });

  it("cidade de fora aparece como 'Cidade, País'; nome desconhecido é aceito; sem detecção o campo já abre", async () => {
    const a = open();
    fireEvent.change(await screen.findByTestId("censo-cidade"), { target: { value: "paris" } });
    fireEvent.click(await screen.findByText("Paris, França"));
    click("censo-sem-bairro");
    await waitFor(() => expect(terr).toEqual([["Paris", null, "França"]]));
    a.unmount();
    st.profile = { ...empty };
    terr.length = 0;
    open();
    fireEvent.change(await screen.findByTestId("censo-cidade"), { target: { value: "Vila Que Não Existe" } });
    fireEvent.click(await screen.findByText("censo.territorio_use:Vila Que Não Existe"));
    click("censo-sem-bairro");
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(terr).toEqual([["Vila Que Não Existe", null, "Brasil"]]);
    expect(toast).not.toHaveBeenCalled();
  });

  it("Voltar: recua a etapa e a barra, guarda o que foi digitado e não apaga o bairro", async () => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: null, lng: null };
    open();
    fireEvent.click(await screen.findByTestId("censo-moro-sim"));
    click("censo-voltar"); // tocou Sim por engano
    expect(screen.getByText("censo.territorio_ask:Goiânia")).toBeTruthy();
    click("censo-moro-sim");
    type("censo-bairro", "centro");
    fireEvent.click(await screen.findByText("Centro"));
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    type("censo-ano", "1985");
    click("censo-pular-nascimento_genero");
    expect(pct()).toBe("censo.steps_percent:40"); // pular também conta
    click("censo-voltar");
    expect(pct()).toBe("censo.steps_percent:20");
    expect((screen.getByTestId("censo-ano") as HTMLInputElement).value).toBe("1985");
    click("censo-voltar");
    const antes = terr.length;
    fireEvent.click(await screen.findByTestId("censo-moro-sim"));
    click("censo-sem-bairro");
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(terr).toHaveLength(antes); // mesma cidade: nada regravado, bairro continua "Centro"
    expect(st.profile.bairro).toBe("Centro");
  });

  it("ano: só números, de 1920 até hoje, com aviso amigável", () => {
    st.profile = { ...empty, address_confirmed: true };
    open();
    fireEvent.click(screen.getByText("voting.male"));
    const btn = () => screen.getByTestId("censo-salvar-nascimento_genero") as HTMLButtonElement;
    expect(screen.getByTestId("censo-ano").getAttribute("inputmode")).toBe("numeric");
    for (const [v, aviso] of [["19", false], ["1919", true], [String(new Date().getFullYear() + 1), true]] as const) {
      type("censo-ano", v);
      expect(!!screen.queryByTestId("censo-ano-aviso")).toBe(aviso);
      expect(btn().disabled).toBe(true);
    }
    type("censo-ano", "a19x90");
    expect((screen.getByTestId("censo-ano") as HTMLInputElement).value).toBe("1990");
    expect(btn().disabled).toBe(false);
  });

  it("profissão: texto solto não salva; 'Outra' abre o campo e só salva depois de escrever", async () => {
    st.profile = { ...empty, address_confirmed: true, data_nascimento: "1980-01-01", genero: "outros" };
    open();
    const btn = () => screen.getByTestId("censo-salvar-profissao") as HTMLButtonElement;
    type("censo-profissao-busca", "saude");
    expect(screen.getAllByTestId("censo-profissao-opcao").length).toBeGreaterThan(3); // busca pela área
    type("censo-profissao-busca", "");
    expect(btn().disabled).toBe(true);
    click("censo-profissao-outra");
    expect(btn().disabled).toBe(true);
    type("censo-profissao-busca", "docente"); // desistiu de "Outra" e digitou de novo
    expect(screen.getByText("Professor(a)")).toBeTruthy();
    click("censo-profissao-outra");
    type("censo-profissao-texto", "Astronauta");
    click("censo-salvar-profissao");
    await waitFor(() => expect(saved[0]).toEqual({ profissao: "Astronauta" }));
  });

  it("território que não salva avisa e não avança", async () => {
    Object.assign(geo, { ip: { cidade: "Goiânia" }, fail: true });
    open();
    fireEvent.click(await screen.findByTestId("censo-moro-sim"));
    fireEvent.click(screen.getByTestId("censo-sem-bairro"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "censo.error" })));
    expect(state("territorio")).toBe("aberto");
  });

  it("a cidade achada é gravada ao abrir, antes de qualquer resposta, e não há 'Agora não' até responder", async () => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: null, lng: null };
    achadas.length = 0;
    open();
    await screen.findByTestId("censo-moro-sim");
    expect(achadas).toEqual([["u1", "Goiânia"]]);
    expect(terr).toEqual([]);
    expect(screen.queryByTestId("censo-sair")).toBeNull();
    click("censo-moro-nao");
    expect(screen.queryByTestId("censo-sair")).toBeNull();
    type("censo-cidade", "anapolis");
    fireEvent.click(await screen.findByText("Anápolis - GO"));
    await waitFor(() => expect(terr).toEqual([["Anápolis", null, "Brasil"]])); // a resposta dele troca a achada
    click("censo-sem-bairro");
    await waitFor(() => expect(state("nascimento_genero")).toBe("aberto"));
    expect(screen.getByTestId("censo-sair")).toBeTruthy();
  });

  it("a cidade não tem 'Pular' em nenhum passo; só o bairro é opcional", async () => {
    geo.ip = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: null, lng: null };
    open();
    await screen.findByTestId("censo-moro-sim");
    expect(screen.queryByText("censo.skip")).toBeNull();
    expect(screen.getByText("censo.privacy_city")).toBeTruthy();
    click("censo-moro-nao");
    expect(screen.queryByText("censo.skip")).toBeNull();
    click("censo-voltar");
    click("censo-moro-sim");
    expect(screen.getByTestId("censo-sem-bairro")).toBeTruthy();
  });

  it("pular o resto não grava nada e nunca prende", () => {
    st.profile = { ...empty, address_confirmed: true };
    open();
    for (const s of ["nascimento_genero", "profissao", "escolaridade", "whatsapp"]) fireEvent.click(screen.getByTestId(`censo-pular-${s}`));
    expect(saved).toHaveLength(0);
    expect(screen.getByTestId("censo-fim")).toBeTruthy();
    expect(screen.getByText("censo.partial_title")).toBeTruthy();
    fireEvent.click(screen.getByTestId("censo-sair"));
    expect(screen.getByTestId("where").textContent).toBe("/dashboard");
  });

  it("mostra só o que falta e não perde a data que já existia", async () => {
    st.profile = { ...empty, address_confirmed: true, profissao: "Gari", escolaridade: "medio", telefone: "+55", data_nascimento: "1980-07-15" };
    open();
    expect(screen.queryByTestId("censo-territorio")).toBeNull();
    expect(screen.queryByTestId("censo-whatsapp")).toBeNull();
    fireEvent.click(screen.getByText("voting.male"));
    fireEvent.click(screen.getByTestId("censo-salvar-nascimento_genero"));
    await waitFor(() => expect(saved[0]).toEqual({ data_nascimento: "1980-07-15", genero: "masculino" }));
  });

  it("erro ao gravar avisa e mantém a pergunta aberta", async () => {
    st.profile = { ...empty, address_confirmed: true, data_nascimento: "1980-01-01", genero: "outros" };
    st.fail = true;
    open();
    fireEvent.change(screen.getByTestId("censo-profissao-busca"), { target: { value: "motorista" } });
    fireEvent.click(screen.getByText("Motorista"));
    fireEvent.click(screen.getByTestId("censo-salvar-profissao"));
    await waitFor(() => expect(toast).toHaveBeenCalledWith(expect.objectContaining({ title: "censo.error" })));
    expect(state("profissao")).toBe("aberto");
  });

  it("porteiro: sem voto ou sem login vai para /entrar; Master nunca preenche aqui; abrir marca como visto", () => {
    st.hasVoted = false;
    const a = open();
    expect(screen.getByTestId("where").textContent).toBe("/entrar");
    a.unmount();
    Object.assign(st, { hasVoted: true, email: "betoborelli9@gmail.com" });
    const b = open();
    expect(screen.getByTestId("where").textContent).toBe("/dashboard");
    b.unmount();
    localStorage.clear();
    st.email = "fan@exemplo.com";
    expect(censusSeen("u1")).toBe(false);
    open();
    expect(censusSeen("u1")).toBe(true);
  });

  it("convite no Início: aparece até completar e leva para a tela", () => {
    const a = open("/inicio");
    expect(screen.getByTestId("census-invite").textContent).toContain("censo.invite_left:4");
    fireEvent.click(screen.getByTestId("census-invite"));
    expect(screen.getByTestId("completar-perfil")).toBeTruthy();
    a.unmount();
    st.profile = { address_confirmed: true, data_nascimento: "1990-01-01", genero: "outros", profissao: "Gari", escolaridade: "medio" };
    open("/inicio");
    expect(screen.queryByTestId("census-invite")).toBeNull();
  });
});
