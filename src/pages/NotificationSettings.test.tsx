// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";

// Notificações (visual novo): o funcionamento é o mesmo de antes — lê as preferências, cria as padrão na 1ª visita,
// cada chave grava na hora e o botão do navegador só funciona onde há suporte.
const h = vi.hoisted(() => ({ upsert: vi.fn((..._a: any[]) => Promise.resolve({ error: null })), row: null as any, push: true }));
const upsert = h.upsert;

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t: (k: string) => k }) }));
vi.mock("@/contexts/UserContext", () => ({ useUser: () => ({ user: { id: "u1" } }) }));
vi.mock("@/lib/push", () => ({ ensurePushSubscription: vi.fn(() => Promise.resolve({ ok: true })), isPushSupported: () => h.push }));
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }));
vi.mock("@/integrations/supabase/client", () => {
  const chain: any = { select: () => chain, eq: () => chain, maybeSingle: () => Promise.resolve({ data: h.row, error: null }), upsert: h.upsert };
  return { supabase: { from: () => chain } };
});

import NotificationSettings from "./NotificationSettings";

const renderPage = () => render(<MemoryRouter><NotificationSettings /></MemoryRouter>);

describe("Notificações", () => {
  beforeEach(() => {
    upsert.mockClear();
    h.row = { alert_kickoff: true, alert_lineup: false, alert_goal: true, alert_fulltime: true };
    h.push = true;
  });

  it("mostra as 4 chaves com o que está salvo", async () => {
    renderPage();
    const lineup = await screen.findByTestId("switch-alert_lineup");
    expect(lineup.getAttribute("aria-checked")).toBe("false");
    expect(screen.getByTestId("switch-alert_goal").getAttribute("aria-checked")).toBe("true");
    expect(screen.getByText("notifications.title")).toBeTruthy();
  });

  it("tocar numa chave grava na hora todas as preferências", async () => {
    renderPage();
    fireEvent.click(await screen.findByTestId("switch-alert_lineup"));
    await waitFor(() => expect(upsert).toHaveBeenCalled());
    expect(upsert).toHaveBeenCalledWith(
      { user_id: "u1", alert_kickoff: true, alert_lineup: true, alert_goal: true, alert_fulltime: true },
      { onConflict: "user_id" },
    );
  });

  it("primeira visita: cria as preferências padrão (todas ligadas), como antes", async () => {
    h.row = null;
    renderPage();
    await waitFor(() => expect(upsert).toHaveBeenCalledWith(
      { user_id: "u1", alert_kickoff: true, alert_lineup: true, alert_goal: true, alert_fulltime: true },
      { onConflict: "user_id" },
    ));
  });

  it("navegador sem suporte: botão desligado e o aviso", async () => {
    h.push = false;
    renderPage();
    expect((await screen.findByTestId("notif-enable-push")).hasAttribute("disabled")).toBe(true);
    expect(screen.getByText("notifications.push_unsupported")).toBeTruthy();
  });
});
