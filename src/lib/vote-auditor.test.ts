import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { runSilentAudit } from "./vote-auditor";

/**
 * O cliente é injetado por parâmetro em runSilentAudit — mockamos a cadeia
 * from/select/eq/neq e from/update/eq capturando colunas e payload.
 */
function makeFakeSupabase(rowsQueue: unknown[][]) {
  const selects: string[] = [];
  let updatePayload: Record<string, unknown> | null = null;
  let selectIdx = 0;

  const supabase = {
    from: (_table: string) => ({
      select: (cols: string) => {
        selects.push(cols);
        const rows = rowsQueue[selectIdx] ?? [];
        selectIdx += 1;
        return {
          eq: () => ({
            neq: async () => ({ data: rows, error: null }),
          }),
        };
      },
      update: (payload: Record<string, unknown>) => {
        updatePayload = payload;
        return { eq: async () => ({ error: null }) };
      },
    }),
  };

  return { supabase, selects, getUpdate: () => updatePayload };
}

describe("runSilentAudit (radar antifraude)", () => {
  beforeEach(() => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    vi.spyOn(console, "error").mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it("seleciona a coluna `email` de votos (não user_email)", async () => {
    const { supabase, selects } = makeFakeSupabase([[], []]);
    await runSilentAudit(supabase, "vote-1", "Clube", "1.2.3.4", "fp-1");
    expect(selects).toHaveLength(2);
    for (const cols of selects) {
      expect(cols).toContain("email");
      expect(cols).not.toContain("user_email");
    }
  });

  it("marca suspeito/pendente quando há duplicidade de IP e não envia fraud_score", async () => {
    const { supabase, getUpdate } = makeFakeSupabase([
      [{ id: "outro", email: "a@b.com", ip_address: "1.2.3.4", fingerprint: "x", created_at: "2026-12-07" }],
      [],
    ]);
    await runSilentAudit(supabase, "vote-1", "Clube", "1.2.3.4", "fp-1");
    const payload = getUpdate();
    expect(payload).toMatchObject({ is_suspicious: true, status_aprovacao: "pendente" });
    expect(payload).not.toHaveProperty("fraud_score");
    expect(String(payload?.motivo_suspicao)).toContain("mesmo IP");
  });

  it("aprova quando não há duplicidade", async () => {
    const { supabase, getUpdate } = makeFakeSupabase([[], []]);
    await runSilentAudit(supabase, "vote-1", "Clube", "1.2.3.4", "fp-1");
    expect(getUpdate()).toMatchObject({
      is_suspicious: false,
      status_aprovacao: "aprovado",
      motivo_suspicao: null,
    });
  });
});
