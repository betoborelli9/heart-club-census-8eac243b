import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import { useHeartClubFixture } from "./useHeartClubFixture";

const VILA = 142;
const HANOI = 3670;
const rows = new Map<number, unknown>();
const game = (home: string, away: string) => ({
  next: [{ id: 1, date: new Date(Date.now() + 86400000).toISOString(), status: "NS", league: { name: "x", round: "1" }, home: { id: 1, name: home }, away: { id: 2, name: away } }],
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      select: () => ({
        eq: (_col: string, value: unknown) => ({
          maybeSingle: async () =>
            table === "profiles"
              ? { data: { time_do_coracao_id: 142 } }
              : { data: rows.has(value as number) ? { payload: rows.get(value as number) } : null },
        }),
      }),
    }),
    channel: () => ({ on: () => ({ subscribe: () => ({}) }) }),
    removeChannel: () => {},
  },
}));

const flush = (ms = 0) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

describe("useHeartClubFixture ao trocar de clube", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    rows.clear();
    rows.set(VILA, game("Vila Nova", "Goias"));
  });
  afterEach(() => vi.useRealTimers());

  const mount = () =>
    renderHook(({ user, team }: { user?: string; team?: number | null }) => useHeartClubFixture(user, team), {
      initialProps: { user: "u1", team: undefined } as { user?: string; team?: number | null },
    });

  it("não mostra o jogo do clube anterior e pega o do novo quando o site termina de gravar", async () => {
    const { result, rerender } = mount();
    await flush();
    expect(result.current.upcoming?.home.name).toBe("Vila Nova");

    rerender({ user: undefined, team: HANOI });
    expect(result.current.upcoming).toBeNull();
    expect(result.current.teamId).toBe(HANOI);
    await flush();
    expect(result.current.loading).toBe(true);

    rows.set(HANOI, game("Viettel", "Ha Noi"));
    await flush(3000);
    expect(result.current.upcoming?.away.name).toBe("Ha Noi");
    expect(result.current.loading).toBe(false);
  });

  it("clube sem número conhecido fica sem jogo, nunca com o do coração", async () => {
    const { result, rerender } = mount();
    await flush();
    rerender({ user: undefined, team: null });
    expect(result.current.upcoming).toBeNull();
    expect(result.current.teamId).toBeNull();
    expect(result.current.loading).toBe(false);
  });

  it("clube sem agenda para de esperar", async () => {
    const { result, rerender } = mount();
    await flush();
    rerender({ user: undefined, team: 999 });
    await flush(25000);
    expect(result.current.loading).toBe(false);
    expect(result.current.upcoming).toBeNull();
  });
});
