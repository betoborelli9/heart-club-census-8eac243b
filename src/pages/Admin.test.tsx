// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

const me: { email: string; role: string | null } = { email: "betoborelli9@gmail.com", role: null };
const pending: { rows: any[] } = { rows: [] };
const calls: { name: string; args?: any }[] = [];

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (name: string, args?: any) => {
      calls.push({ name, args });
      if (name === "admin_votos_pendentes") return Promise.resolve({ data: pending.rows, error: null });
      if (name === "admin_approve_vote" || name === "admin_reject_vote") {
        pending.rows = pending.rows.filter((r) => r.id !== args.p_voto_id);
        return Promise.resolve({ data: null, error: null });
      }
      return Promise.resolve({ data: [], error: null });
    },
    from: () => ({ select: () => ({ eq: () => Promise.resolve({ count: 0 }) }) }),
  },
}));
// objetos fixos por teste, como no site
let userCtx: any;
vi.mock("@/contexts/UserContext", () => ({ useUser: () => userCtx }));
vi.mock("@/hooks/use-toast", () => {
  const toast = () => {};
  return { useToast: () => ({ toast }) };
});

const { stub } = vi.hoisted(() => ({ stub: (testId: string) => () => ({ default: () => <div data-testid={testId} /> }) }));
vi.mock("@/components/admin/AdminAuditTable", stub("panel-audit"));
vi.mock("@/components/admin/AdminSympathyTable", stub("panel-sympathy"));
vi.mock("@/components/admin/AdminBIStats", stub("panel-bi"));
vi.mock("@/components/admin/AdminCorrectionsTable", stub("panel-corrections"));
vi.mock("@/components/admin/AccessStats", stub("panel-access"));
vi.mock("@/components/admin/PartnerMediaKit", stub("panel-mediakit"));
vi.mock("@/components/admin/WhatsAppCampaign", stub("panel-whatsapp"));
vi.mock("@/components/admin/IncompleteProfiles", stub("panel-incomplete"));
vi.mock("@/components/admin/PartnerRequests", stub("panel-partners"));
vi.mock("@/components/admin/NeighborhoodDominance", stub("panel-neighborhoods"));
vi.mock("@/components/admin/SocioeconomicProfile", stub("panel-socio"));
vi.mock("@/components/admin/AffinityEcosystem", stub("panel-affinity"));
vi.mock("@/components/admin/PressReleaseGenerator", stub("panel-press"));
vi.mock("@/components/admin/RevenueTerminal", stub("panel-revenue"));
vi.mock("@/components/admin/BehavioralAudit", stub("panel-behavior"));
vi.mock("@/components/ambassador/FanaticCities", stub("panel-cities"));
vi.mock("@/components/admin/AmbassadorsList", stub("panel-ambassadors"));
vi.mock("@/components/admin/AdminRemovals", stub("panel-removals"));
vi.mock("@/components/admin/ExecutiveReportButton", stub("btn-report"));
vi.mock("@/components/admin/ResetTestDataButton", stub("btn-reset-tests"));
vi.mock("@/components/admin/ResetMyVoteButton", stub("btn-reset-vote"));
vi.mock("@/components/admin/RankingTextButton", stub("btn-ranking"));

import Admin from "./Admin";

const renderAdmin = () => {
  userCtx = { user: { id: "u", email: me.email }, profile: { role: me.role }, isLoading: false };
  return render(
    <MemoryRouter>
      <Admin />
    </MemoryRouter>,
  );
};

const oneCase = {
  id: "v2",
  nome: "Novo Torcedor",
  email: "novo@exemplo.com",
  clube: "Vila Nova",
  quando: "2026-12-16T13:00:00Z",
  motivo: "MESMO IP",
  iguais: [{ id: "v1", nome: "Antigo Torcedor", email: "antigo@exemplo.com", clube: "Flamengo", quando: "2026-12-01T13:00:00Z", status: "aprovado", mesmo_ip: true, mesmo_aparelho: false }],
};

describe("Admin organizado", () => {
  beforeEach(() => {
    cleanup();
    me.email = "betoborelli9@gmail.com";
    me.role = null;
    pending.rows = [];
    calls.length = 0;
  });

  it("no alto só ranking, relatório e Ferramentas; o resto abre dentro de Ferramentas e não há 'Dashboard'", async () => {
    renderAdmin();
    await screen.findByTestId("btn-ranking");
    expect(screen.getByTestId("btn-report")).toBeTruthy();
    expect(screen.queryByTestId("admin-tools")).toBeNull();
    expect(screen.queryByTestId("btn-reset-tests")).toBeNull();
    expect(screen.queryByText("Dashboard")).toBeNull();
    fireEvent.click(screen.getByText("Ferramentas"));
    const tools = screen.getByTestId("admin-tools");
    for (const label of ["Corrigir Votos", "Meu Perfil (Master)", "Votos Fictícios"]) expect(within(tools).getByText(label)).toBeTruthy();
    expect(within(tools).getByTestId("btn-reset-vote")).toBeTruthy();
    expect(within(tools).getByTestId("btn-reset-tests")).toBeTruthy();
  });

  it("voto pendente pisca com o número; no caso aparecem o novo e o antigo, e Aprovar tira da fila", async () => {
    pending.rows = [oneCase];
    renderAdmin();
    const badge = await screen.findByTestId("pending-group");
    expect(badge.textContent).toBe("1");
    expect(badge.className).toContain("animate-pulse");
    fireEvent.click(screen.getByTestId("group-votos"));
    const card = await screen.findByTestId("pending-case");
    expect(within(card).getByTestId("pending-new").textContent).toContain("Novo Torcedor");
    expect(within(card).getByTestId("pending-others").textContent).toContain("Antigo Torcedor");
    expect(within(card).getByTestId("pending-others").textContent).toContain("mesmo IP");
    fireEvent.click(within(card).getByText("Aprovar"));
    await screen.findByTestId("pending-empty");
    expect(calls.find((c) => c.name === "admin_approve_vote")?.args).toEqual({ p_voto_id: "v2" });
    await waitFor(() => expect(screen.queryByTestId("pending-group")).toBeNull());
  });

  it("gestor entra no painel, vê os assuntos e não tem Ferramentas", async () => {
    me.email = "gestor@exemplo.com";
    me.role = "gestor";
    renderAdmin();
    await screen.findByTestId("group-votos");
    for (const g of ["torcida", "divulgacao", "parceiros"]) expect(screen.getByTestId(`group-${g}`)).toBeTruthy();
    expect(screen.queryByText("Ferramentas")).toBeNull();
  });

  it("torcedor comum não entra", async () => {
    me.email = "fan@exemplo.com";
    me.role = "user";
    renderAdmin();
    expect(await screen.findByText("Acesso Restrito")).toBeTruthy();
    expect(screen.queryByTestId("group-votos")).toBeNull();
  });
});
