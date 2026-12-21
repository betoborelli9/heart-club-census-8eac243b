// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes, useLocation } from "react-router-dom";

const crac = { id: 639, nome: "CRAC", cidade: "Catalão, Goiás", pais: "Brazil", api_id: "10671", escudo_url: "https://media.api-sports.io/football/teams/10671.png" };
const db: { rows: any[]; fail: boolean } = { rows: [], fail: false };
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: () => {
      let rows = db.rows;
      const q: any = {
        select: () => q,
        eq: (col: string, v: any) => ((rows = rows.filter((r) => String(r[col]) === String(v))), q),
        ilike: (_: string, p: string) => ((rows = rows.filter((r) => new RegExp(`^${p.replace(/%/g, ".*")}$`, "i").test(r.nome))), q),
        limit: () => (db.fail ? Promise.reject(new Error("sem rede")) : Promise.resolve({ data: rows })),
      };
      return q;
    },
  },
}));
import TimeLink from "./TimeLink";
import { clubVotePath, parseClubLink } from "@/lib/club-link";
import { decodePendingVoteParam } from "@/lib/entry-flow";

const Where = () => {
  const l = useLocation();
  return <div data-testid="where">{l.pathname + l.search}</div>;
};
const open = async (url: string) => {
  render(
    <MemoryRouter initialEntries={[url]}>
      <Routes>
        <Route path="/time/:slug" element={<TimeLink />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );
  await waitFor(() => screen.getByTestId("where"));
  const where = new URL("https://x.test" + screen.getByTestId("where").textContent);
  return { path: where.pathname, club: decodePendingVoteParam(where.searchParams.get("pv"))?.club ?? null, params: where.searchParams };
};

describe("link do clube (QR Code)", () => {
  beforeEach(() => {
    db.rows = [crac, { id: 1, nome: "Nacional", api_id: "5" }, { id: 2, nome: "Nacional", api_id: "6" }];
    db.fail = false;
  });

  it("o caminho do CRAC é fixo (vai para ingresso impresso: não pode mudar)", () => {
    expect(clubVotePath({ name: "CRAC", id: "639", api_id: 10671 })).toBe("/time/crac-10671");
    expect(clubVotePath({ name: "Trem Desportivo Clube", id: "12", api_id: null })).toBe("/time/trem-desportivo-clube-c12");
    expect(parseClubLink("trem-desportivo-clube-c12")).toMatchObject({ cacheId: 12 });
    expect(parseClubLink("../<script>")).toEqual({ slug: "script" });
  });

  it("abre /entrar com o CRAC escolhido, com escudo, e mantém o código do embaixador", async () => {
    const r = await open("/time/crac-10671?ref=ABC");
    expect(r.path).toBe("/entrar");
    expect(r.club).toMatchObject({ name: "CRAC", api_id: 10671, logo: crac.escudo_url });
    expect(r.params.get("ref")).toBe("ABC");
  });

  it("só o nome também funciona, menos quando há dois clubes iguais", async () => {
    expect((await open("/time/crac")).club?.name).toBe("CRAC");
  });
  it("nome repetido ou clube que não existe: cai na busca normal", async () => {
    const r = await open("/time/nacional");
    expect([r.path, r.club]).toEqual(["/entrar", null]);
  });
  it("sem internet: cai na busca normal, nunca trava", async () => {
    db.fail = true;
    const r = await open("/time/crac-10671");
    expect([r.path, r.club]).toEqual(["/entrar", null]);
  });
});
