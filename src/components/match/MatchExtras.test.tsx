// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";

// Extras do próximo jogo: chance de vitória, últimos 5 e palpite (1 por jogo; % só depois de palpitar; Master/simulação não gravam).
const calls: { insert: any[]; rpc: any[] } = { insert: [], rpc: [] };
const who: { id: string | null; email: string; sim: boolean } = { id: "u1", email: "fan@x.com", sim: false };
let existing: any = null;
let seasons: Record<number, any> = {};
const ctx = () => ({ user: who.id ? { id: who.id, email: who.email } : null, realUser: { email: who.email }, simActive: who.sim });
let stableCtx = ctx();

vi.mock("@/contexts/UserContext", () => ({ useUser: () => stableCtx }));
vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@/hooks/useTeamPalette", () => ({ useTeamPalette: () => ({ palette: { accent: "#E30613" } }) }));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    functions: { invoke: (_n: string, o: any) => Promise.resolve({ data: seasons[o.body.teamId] ?? { error: "x" }, error: null }) },
    rpc: (fn: string, args: any) => {
      calls.rpc.push({ fn, args });
      return Promise.resolve({ data: existing, error: null });
    },
    from: () => ({
      insert: (row: any) => {
        calls.insert.push(row);
        existing = { home: 2, draw: 1, away: 1, total: 4, mine: row.pick };
        return Promise.resolve({ error: null });
      },
    }),
  },
}));

import MatchExtras from "./MatchExtras";

const fixture: any = {
  id: 501,
  date: "2026-10-11T20:30:00Z",
  status: "NS",
  league: { id: 72, name: "Serie B", logo: "", round: "R30" },
  home: { id: 10, name: "Vila Nova", logo: "" },
  away: { id: 20, name: "Anápolis", logo: "" },
};
const season = (gf: number, ga: number, form: string[]) => ({ summary: { played: 20, goalsFor: gf, goalsAgainst: ga, form } });

describe("MatchExtras", () => {
  beforeEach(() => {
    calls.insert = [];
    calls.rpc = [];
    existing = null;
    who.id = "u1";
    who.email = "fan@x.com";
    who.sim = false;
    stableCtx = ctx();
    seasons = { 10: season(36, 14, ["V", "V", "D", "V", "E"]), 20: season(18, 30, ["D", "D", "E", "V", "D"]) };
  });

  it("mostra a chance de vitória (soma 100) e os últimos 5 do time do torcedor", async () => {
    render(<MatchExtras fixture={fixture} teamId={10} />);
    expect(await screen.findByTestId("win-chances")).toBeTruthy();
    const pct = ["home", "draw", "away"].map((s) => Number(screen.getByTestId(`chance-${s}`).textContent!.match(/(\d+)%/)![1]));
    expect(pct.reduce((a, b) => a + b, 0)).toBe(100);
    expect(screen.getAllByTestId("form-dot").map((e) => e.textContent)).toEqual(["V", "V", "D", "V", "E"]);
  });

  it("sem dados da temporada: some a chance e os últimos 5, mas o palpite continua", async () => {
    seasons = {};
    render(<MatchExtras fixture={fixture} teamId={10} />);
    await screen.findByTestId("palpite");
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId("win-chances")).toBeNull();
    expect(screen.queryByTestId("last5")).toBeNull();
  });

  it("palpite grava 1 vez e depois mostra o que a torcida acha em %", async () => {
    render(<MatchExtras fixture={fixture} teamId={10} />);
    fireEvent.click(await screen.findByTestId("pick-home"));
    await waitFor(() => expect(calls.insert).toEqual([{ user_id: "u1", fixture_id: 501, pick: "home" }]));
    expect((await screen.findByTestId("pick-pct-home")).textContent).toBe("50%");
    expect(screen.getByTestId("pick-pct-draw").textContent).toBe("25%");
    // já palpitou: os botões travam, não grava de novo
    fireEvent.click(screen.getByTestId("pick-away"));
    expect(calls.insert.length).toBe(1);
  });

  it("antes de palpitar NÃO aparece percentual nenhum", async () => {
    render(<MatchExtras fixture={fixture} teamId={10} />);
    await screen.findByTestId("pick-home");
    expect(screen.queryByTestId("pick-pct-home")).toBeNull();
  });

  it("quem já palpitou antes volta e já vê o resultado, sem palpitar de novo", async () => {
    existing = { home: 3, draw: 0, away: 1, total: 4, mine: "away" };
    render(<MatchExtras fixture={fixture} teamId={10} />);
    expect((await screen.findByTestId("pick-pct-away")).textContent).toBe("25%");
    expect(screen.getByTestId("pick-away").getAttribute("aria-pressed")).toBe("true");
  });

  it("Master (e simulação de torcedor novo) NÃO grava palpite", async () => {
    who.email = "betoborelli9@gmail.com";
    stableCtx = ctx();
    render(<MatchExtras fixture={fixture} teamId={10} />);
    fireEvent.click(await screen.findByTestId("pick-draw"));
    await new Promise((r) => setTimeout(r, 30));
    expect(calls.insert).toEqual([]);
    expect(screen.getByTestId("pick-draw").getAttribute("aria-pressed")).toBe("true");
  });
});
