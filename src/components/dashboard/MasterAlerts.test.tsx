// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const answers: Record<string, unknown> = {
  admin_total_votos: { total: 113, hoje: 2, sete_dias: 11, clubes: 21 },
  admin_get_api_health: [
    {
      service: "API-Football",
      healthy: true,
      details: { days_until_renewal: 20, requests_used: 120, requests_limit: 7500, subscription_end: "2026-10-24T00:00:00Z" },
      checked_at: "2026-10-04T12:00:00Z",
    },
  ],
  admin_get_lovable_alerts: [
    {
      sha: "9eaa718abc",
      branch: "main",
      message: "Lovable update",
      committed_at: "2026-10-03T20:16:00Z",
      files: ["src/integrations/supabase/client.ts"],
      critical_files: ["src/integrations/supabase/client.ts"],
      is_critical: true,
      url: null,
    },
  ],
  admin_get_db_health: {
    connections: 22,
    max_connections: 60,
    http_log_bytes: 49152,
    cron_log_bytes: 90112,
    yellow_bytes: 26214400,
    red_bytes: 52428800,
    last_cleanup_at: null,
    last_cleanup_ok: null,
  },
};

vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    rpc: (fn: string) => Promise.resolve({ data: answers[fn] ?? null, error: null }),
  },
}));

import MasterAlerts from "./MasterAlerts";

const renderAlerts = () =>
  render(
    <MemoryRouter initialEntries={["/inicio"]}>
      <Routes>
        <Route path="/inicio" element={<MasterAlerts />} />
        <Route path="/admin" element={<div data-testid="admin-page" />} />
      </Routes>
    </MemoryRouter>,
  );

describe("MasterAlerts", () => {
  it("mostra API-Football, Supabase, aviso da Lovable e termômetros", async () => {
    renderAlerts();
    await waitFor(() => expect(screen.getByTestId("master-total-votos").textContent).toContain("113 votos no total"));
    await waitFor(() => expect(screen.getByText(/API-Football vence em/)).toBeTruthy());
    expect(screen.getByText(/120\/7500 requisições usadas hoje/)).toBeTruthy();
    expect(screen.getByText(/Supabase/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/A Lovable subiu 1 alteração/)).toBeTruthy());
    expect(screen.getByText(/arquivo crítico/)).toBeTruthy();
    await waitFor(() => expect(screen.getByText(/Saúde do banco/)).toBeTruthy());
    expect(screen.getByText("22/60")).toBeTruthy();
    expect(screen.getByText(/Servidor com folga/)).toBeTruthy();
  });

  it("botãozinho do Master: verde piscando com voto novo, vermelho piscando sem voto; clicar zera e abre o painel", async () => {
    localStorage.clear();
    answers.count_votes_since = 3;
    renderAlerts();
    const btn = await screen.findByTestId("master-pulse");
    await waitFor(() => expect(btn.getAttribute("data-state")).toBe("new"));
    expect(btn.textContent).toContain("3 votos novos");
    expect(btn.className).toMatch(/bg-green-600/);
    expect(btn.className).toMatch(/animate-pulse/);
    fireEvent.click(btn);
    expect(localStorage.getItem("master_admin_last_seen")).toBeTruthy();
    expect(await screen.findByTestId("admin-page")).toBeTruthy();
  });

  it("sem voto novo: vermelho piscando e 'Nenhum voto novo'; 1 voto fica no singular", async () => {
    localStorage.clear();
    answers.count_votes_since = 0;
    const { unmount } = renderAlerts();
    const btn = await screen.findByTestId("master-pulse");
    await waitFor(() => expect(btn.getAttribute("data-state")).toBe("none"));
    expect(btn.textContent).toContain("Nenhum voto novo");
    expect(btn.className).toMatch(/bg-red-600/);
    unmount();
    answers.count_votes_since = 1;
    renderAlerts();
    const one = await screen.findByTestId("master-pulse");
    await waitFor(() => expect(one.textContent).toContain("1 voto novo"));
    expect(one.textContent).not.toContain("votos novos");
  });

  it("gestor vê votos, contas e avisos, sem nenhum botão nem link", async () => {
    cleanup();
    localStorage.clear();
    render(
      <MemoryRouter>
        <MasterAlerts readOnly />
      </MemoryRouter>,
    );
    await waitFor(() => expect(screen.getByText(/API-Football vence em/)).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/A Lovable subiu 1 alteração/)).toBeTruthy());
    await waitFor(() => expect(screen.getByText(/Saúde do banco/)).toBeTruthy());
    const box = screen.getByTestId("master-alerts");
    expect(box.querySelectorAll("button, a")).toHaveLength(0);
    expect(box.textContent).toContain("somente para ver");
  });

  it("não derruba a tela se o banco devolver lixo", async () => {
    answers.admin_get_db_health = "lixo";
    answers.admin_get_lovable_alerts = null;
    renderAlerts();
    await waitFor(() => expect(screen.getByText(/API-Football vence em/)).toBeTruthy());
  });
});
