// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";

const st: any = {};
vi.mock("@/contexts/UserContext", () => ({ useUser: () => st }));
const geo = vi.fn();
vi.mock("@/lib/address", () => ({ captureIpAudit: () => geo() }));
const writes: any[] = [];
let rows: any[] = [{ id: "x" }]; // linhas que o banco devolve: vazio = cidade já confirmada
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      update: (data: any) => {
        const w: any = { table, data, filters: [] };
        const q: any = { then: (ok: any) => { writes.push(w); return Promise.resolve({ data: rows, error: null }).then(ok); } };
        for (const m of ["eq", "or", "not", "select"]) q[m] = (...a: any[]) => { w.filters.push([m, ...a]); return q; };
        return q;
      },
    }),
  },
}));
import FanCityFiller from "./FanCityFiller";

let n = 0;
const GYN = { cidade: "Goiânia", estado: "Goiás", pais: "Brasil", lat: -16.6, lng: -49.2, movel: false };
const settle = () => new Promise((r) => setTimeout(r, 20));

describe("cidade de quem está sem, ao entrar", () => {
  beforeEach(() => {
    const id = `u${++n}`;
    Object.assign(st, { realUser: { id, email: "fan@exemplo.com" }, profile: { id, cidade: null, address_confirmed: false }, hasVoted: true, isAuthReady: true, isLoading: false, simActive: false });
    writes.length = 0;
    rows = [{ id: "x" }];
    geo.mockReset().mockResolvedValue(GYN);
  });

  it("sem cidade: grava no perfil e no voto, sem marcar como confirmada", async () => {
    render(<FanCityFiller />);
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes.map((w) => w.table)).toEqual(["profiles", "votos"]);
    for (const w of writes) {
      expect(w.data).toMatchObject({ cidade: "Goiânia", estado: "Goiás" });
      expect(w.data).not.toHaveProperty("address_confirmed");
    }
    expect(writes[0].filters).toContainEqual(["not", "address_confirmed", "is", true]);
  });

  it.each([
    ["já tem cidade", () => (st.profile.cidade = "Anápolis")],
    ["já confirmou", () => (st.profile.address_confirmed = true)],
    ["não votou", () => (st.hasVoted = false)],
    ["é o Master", () => (st.realUser.email = "betoborelli9@gmail.com")],
    ["teste do Master", () => (st.simActive = true)],
  ])("%s: nem consulta, nem grava", async (_n, set) => {
    set();
    render(<FanCityFiller />);
    await settle();
    expect(geo).not.toHaveBeenCalled();
    expect(writes).toHaveLength(0);
  });

  it("cidade confirmada no meio do caminho: o banco recusa e o voto não é tocado", async () => {
    rows = [];
    render(<FanCityFiller />);
    await waitFor(() => expect(writes).toHaveLength(1));
    await settle();
    expect(writes.map((w) => w.table)).toEqual(["profiles"]);
  });

  it("4G: grava também, mas só se estiver vazia", async () => {
    geo.mockResolvedValue({ ...GYN, movel: true });
    render(<FanCityFiller />);
    await waitFor(() => expect(writes).toHaveLength(2));
    expect(writes[0].filters).toContainEqual(["or", "cidade.is.null,cidade.eq."]);
  });

  it("sem acordo entre as fontes: não grava chute", async () => {
    geo.mockResolvedValue({ ...GYN, cidade: null });
    render(<FanCityFiller />);
    await settle();
    expect(writes).toHaveLength(0);
  });
});
