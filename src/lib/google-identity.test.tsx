// Login direto com o Google (sem o endereço do Supabase na tela do Google): ida, volta e segurança (state + nonce).
import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";

const signInWithIdToken = vi.fn();
const toast = vi.fn();
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { signInWithIdToken: (...a: unknown[]) => signInWithIdToken(...a) } } }));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast }) }));
vi.mock("@/hooks/useTranslationApp", () => ({ useTranslationApp: () => ({ t: (k: string) => k, language: "pt" }) }));

import { GOOGLE_CALLBACK_PATH, buildGoogleAuthUrl, readGoogleCallback, sha256Hex } from "./google-identity";
import AuthGoogle from "@/pages/AuthGoogle";

const ORIGIN = "https://www.votenoseutime.com.br";

beforeEach(() => {
  sessionStorage.clear();
  signInWithIdToken.mockReset();
  toast.mockReset();
});

describe("ida para o Google", () => {
  it("volta para o PRÓPRIO site e manda só o resumo do nonce", async () => {
    const url = new URL(await buildGoogleAuthUrl(ORIGIN, "cliente.apps.googleusercontent.com", "pt"));
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("redirect_uri")).toBe(`${ORIGIN}${GOOGLE_CALLBACK_PATH}`);
    expect(url.searchParams.get("redirect_uri")).not.toContain("supabase");
    expect(url.searchParams.get("response_type")).toBe("id_token");
    const saved = JSON.parse(sessionStorage.getItem("hc_google_oidc")!);
    expect(url.searchParams.get("nonce")).toBe(await sha256Hex(saved.nonce));
    expect(url.searchParams.get("nonce")).not.toBe(saved.nonce);
    expect(url.searchParams.get("state")).toBe(saved.state);
  });
});

describe("volta do Google", () => {
  it("aceita só com o state certo e apaga o que estava guardado", async () => {
    await buildGoogleAuthUrl(ORIGIN, "c", "pt");
    const { state, nonce } = JSON.parse(sessionStorage.getItem("hc_google_oidc")!);
    expect(readGoogleCallback(`#id_token=tok&state=${state}`)).toEqual({ ok: true, idToken: "tok", nonce });
    expect(sessionStorage.getItem("hc_google_oidc")).toBeNull();
  });
  it("state forjado ou ausente é recusado", async () => {
    await buildGoogleAuthUrl(ORIGIN, "c");
    expect(readGoogleCallback("#id_token=tok&state=outro")).toEqual({ ok: false, reason: "invalid" });
    expect(readGoogleCallback("#id_token=tok")).toEqual({ ok: false, reason: "invalid" });
  });
  it("cancelou no Google", () => {
    expect(readGoogleCallback("#error=access_denied")).toEqual({ ok: false, reason: "cancelled" });
  });
});

describe("tela /auth/google", () => {
  const renderAt = (hash: string) => {
    window.history.replaceState(null, "", `/auth/google${hash}`);
    let landed = "";
    const Spy = ({ name }: { name: string }) => {
      landed = name;
      return null;
    };
    render(
      <MemoryRouter initialEntries={["/auth/google"]}>
        <Routes>
          <Route path="/auth/google" element={<AuthGoogle />} />
          <Route path="/" element={<Spy name="home" />} />
          <Route path="/entrar" element={<Spy name="entrar" />} />
        </Routes>
      </MemoryRouter>,
    );
    return () => landed;
  };

  it("entrega o token e o nonce ao Supabase e segue para o início; o token sai do endereço", async () => {
    await buildGoogleAuthUrl(ORIGIN, "c");
    const { state, nonce } = JSON.parse(sessionStorage.getItem("hc_google_oidc")!);
    signInWithIdToken.mockResolvedValue({ error: null });
    const landed = renderAt(`#id_token=tok&state=${state}`);
    await waitFor(() => expect(landed()).toBe("home"));
    expect(signInWithIdToken).toHaveBeenCalledWith({ provider: "google", token: "tok", nonce });
    expect(window.location.hash).toBe("");
  });

  it("retorno inválido volta para 'Entre na sua conta' com aviso, sem chamar o Supabase", async () => {
    const landed = renderAt("#id_token=tok&state=x");
    await waitFor(() => expect(landed()).toBe("entrar"));
    expect(signInWithIdToken).not.toHaveBeenCalled();
    expect(toast).toHaveBeenCalled();
  });

  it("Supabase recusou: volta com aviso", async () => {
    await buildGoogleAuthUrl(ORIGIN, "c");
    const { state } = JSON.parse(sessionStorage.getItem("hc_google_oidc")!);
    signInWithIdToken.mockResolvedValue({ error: { message: "bad" } });
    const landed = renderAt(`#id_token=tok&state=${state}`);
    await waitFor(() => expect(landed()).toBe("entrar"));
    expect(toast).toHaveBeenCalled();
  });
});
