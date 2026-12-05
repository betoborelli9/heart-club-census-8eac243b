/**
 * [CAMINHO]: src/lib/google-identity.ts
 * [MÓDULO]: Login com Google DIRETO pelo site (OpenID Connect), sem passar pelo endereço do Supabase.
 * Antes o Google mostrava "Prosseguir para tmttlchkqjtbusfdwyrx.supabase.co" (o retorno ia para o Supabase).
 * Agora o retorno vem para o próprio site (/auth/google) e o Google mostra o nosso domínio (ou "Heart Club",
 * depois que a marca for verificada no Google Cloud). O site entrega o "ID token" do Google ao Supabase
 * (signInWithIdToken), que confere a assinatura do Google e o "nonce".
 *
 * Segurança:
 *  - nonce aleatório: o Google recebe o resumo SHA-256 e o Supabase recebe o original (impede reaproveitar um token);
 *  - state aleatório guardado na aba: o retorno só é aceito se o state bater (impede retorno forjado);
 *  - os dois ficam no sessionStorage só até o retorno e são apagados ao usar.
 * Sem VITE_GOOGLE_CLIENT_ID configurado, o site continua no caminho antigo (signInWithOAuth do Supabase).
 */

export const GOOGLE_CALLBACK_PATH = "/auth/google";
const STORE_KEY = "hc_google_oidc";
const MAX_AGE_MS = 10 * 60 * 1000;

export function googleClientId(): string | null {
  const id = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined)?.trim();
  return id ? id : null;
}

function randomToken(bytes = 32): string {
  const a = new Uint8Array(bytes);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Monta o endereço do Google e guarda nonce/state na aba. `origin` = endereço do site que está aberto agora. */
export async function buildGoogleAuthUrl(origin: string, clientId: string, locale?: string): Promise<string> {
  const nonce = randomToken();
  const state = randomToken(16);
  sessionStorage.setItem(STORE_KEY, JSON.stringify({ nonce, state, at: Date.now() }));
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}${GOOGLE_CALLBACK_PATH}`,
    response_type: "id_token",
    scope: "openid email profile",
    nonce: await sha256Hex(nonce),
    state,
    prompt: "select_account",
  });
  if (locale) p.set("hl", locale);
  return `https://accounts.google.com/o/oauth2/v2/auth?${p.toString()}`;
}

export type GoogleCallback =
  | { ok: true; idToken: string; nonce: string }
  | { ok: false; reason: "cancelled" | "invalid" | "expired" };

/** Lê o retorno do Google (#id_token=…&state=…) e confere com o que a aba guardou. Sempre apaga o que estava guardado. */
export function readGoogleCallback(hash: string): GoogleCallback {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  let saved: { nonce?: string; state?: string; at?: number } = {};
  try {
    saved = JSON.parse(sessionStorage.getItem(STORE_KEY) || "{}");
  } catch {
    saved = {};
  }
  sessionStorage.removeItem(STORE_KEY);
  if (params.get("error")) return { ok: false, reason: "cancelled" };
  const idToken = params.get("id_token");
  const state = params.get("state");
  if (!idToken || !state || !saved.state || !saved.nonce || state !== saved.state) return { ok: false, reason: "invalid" };
  if (!saved.at || Date.now() - saved.at > MAX_AGE_MS) return { ok: false, reason: "expired" };
  return { ok: true, idToken, nonce: saved.nonce };
}
