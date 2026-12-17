// Chamada de IA com reserva automática.
//
// 1º tenta o gateway do Lovable (como sempre foi).
// Se ele recusar por falta de créditos (402), limite (429) ou queda (5xx/rede),
// a mesma pergunta vai direto para o Google Gemini com a chave própria do
// projeto (GEMINI_API_KEY). A resposta volta no MESMO formato do Lovable
// ({ choices: [{ message: { content } }] }), então quem chama não muda nada.
//
// Quando o saldo do Lovable for recarregado, ele volta a ser usado sozinho.

const LOVABLE_URL = "https://ai.gateway.lovable.dev/v1/chat/completions";
const GEMINI_BASE = "https://generativelanguage.googleapis.com/v1beta/models";

// Modelos do Google, do melhor para o mais leve. Se um deixar de existir
// (404), passa para o próximo e lembra qual funcionou.
const GEMINI_PRO = ["gemini-3.5-pro", "gemini-3.5-flash", "gemini-3.5-flash-lite"];
const GEMINI_FLASH = ["gemini-3.5-flash", "gemini-3.5-flash-lite"];
const deadModels = new Set<string>();

const FALLBACK_STATUS = new Set([402, 429, 500, 502, 503, 504]);
// Sem créditos não adianta insistir a cada chamada: pula o Lovable por 10 min.
let lovableSkipUntil = 0;

type ChatMessage = { role?: string; content?: unknown };

function isAbort(e: unknown): boolean {
  return e instanceof DOMException && (e.name === "AbortError" || e.name === "TimeoutError");
}

function textOf(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content.map((p) => (typeof p === "string" ? p : String((p as { text?: string })?.text ?? ""))).join("");
  }
  return content == null ? "" : String(content);
}

/** Traduz o pedido no formato do Lovable/OpenAI para o formato do Gemini. */
export function toGeminiRequest(body: Record<string, unknown>) {
  const messages = (Array.isArray(body.messages) ? body.messages : []) as ChatMessage[];
  const system = messages.filter((m) => m.role === "system").map((m) => textOf(m.content)).join("\n\n");
  const contents = messages
    .filter((m) => m.role !== "system")
    .map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: textOf(m.content) }] }));

  const tools = Array.isArray(body.tools) ? body.tools as { type?: string }[] : [];
  const useSearch = tools.some((t) => t?.type === "google_search");

  const generationConfig: Record<string, unknown> = {};
  if (typeof body.temperature === "number") generationConfig.temperature = body.temperature;
  if (typeof body.max_tokens === "number") generationConfig.maxOutputTokens = body.max_tokens;

  return {
    ...(system ? { systemInstruction: { parts: [{ text: system }] } } : {}),
    contents,
    ...(useSearch ? { tools: [{ google_search: {} }] } : {}),
    ...(Object.keys(generationConfig).length ? { generationConfig } : {}),
  };
}

/** Lê o texto da resposta do Gemini. */
export function geminiText(data: unknown): string {
  const parts = (data as { candidates?: { content?: { parts?: { text?: string; thought?: boolean }[] } }[] })
    ?.candidates?.[0]?.content?.parts;
  if (!Array.isArray(parts)) return "";
  return parts.filter((p) => !p?.thought).map((p) => p?.text ?? "").join("").trim();
}

function chatResponse(content: string): Response {
  return new Response(
    JSON.stringify({ choices: [{ index: 0, message: { role: "assistant", content } }] }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}

async function callGemini(body: Record<string, unknown>, signal?: AbortSignal | null): Promise<Response> {
  const key = Deno.env.get("GEMINI_API_KEY") || "";
  if (!key) {
    return new Response(JSON.stringify({ error: "GEMINI_API_KEY ausente" }), { status: 503 });
  }
  const wanted = String(body.model || "");
  const chain = (wanted.includes("pro") ? GEMINI_PRO : GEMINI_FLASH).filter((m) => !deadModels.has(m));
  const payload = JSON.stringify(toGeminiRequest(body));

  let last: Response | null = null;
  for (const model of chain) {
    const res = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: payload,
      signal: signal ?? undefined,
    });
    if (res.ok) {
      const text = geminiText(await res.json());
      if (!text) {
        last = new Response(JSON.stringify({ error: `Gemini ${model} sem texto` }), { status: 502 });
        continue;
      }
      return chatResponse(text);
    }
    const errText = await res.text();
    console.error(`[ai-chat] Gemini ${model} error:`, res.status, errText.slice(0, 200));
    if (res.status === 404) deadModels.add(model);
    last = new Response(errText, { status: res.status });
    // Só tenta o próximo modelo quando este não existe, está sobrecarregado ou falhou.
    if (![404, 429, 500, 502, 503, 504].includes(res.status)) break;
  }
  return last ?? new Response(JSON.stringify({ error: "nenhum modelo Gemini disponível" }), { status: 503 });
}

/**
 * Para quem já fala direto com o Gemini (formato generateContent):
 * escolhe sozinho um modelo que ainda exista. Devolve a Response crua do Google.
 */
export async function geminiGenerate(init: RequestInit, prefer: "pro" | "flash" = "flash"): Promise<Response> {
  const key = Deno.env.get("GEMINI_API_KEY") || "";
  const chain = (prefer === "pro" ? GEMINI_PRO : GEMINI_FLASH).filter((m) => !deadModels.has(m));
  let last: Response | null = null;
  for (const model of chain) {
    const res = await fetch(`${GEMINI_BASE}/${model}:generateContent`, {
      ...init,
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    });
    if (res.ok) return res;
    const errText = await res.text();
    console.error(`[ai-chat] Gemini ${model} error:`, res.status, errText.slice(0, 1500).replace(/\s+/g, " "));
    last = new Response(errText, { status: res.status, headers: { "Content-Type": "application/json" } });
    if (res.status === 404) deadModels.add(model);
    // Modelo inexistente ou sem cota agora: tenta o próximo; outros erros voltam direto.
    if (res.status !== 404 && res.status !== 429 && res.status < 500) return last;
  }
  return last ?? new Response(JSON.stringify({ error: { message: "nenhum modelo Gemini disponível" } }), { status: 503 });
}

/**
 * Substitui `fetch("https://ai.gateway.lovable.dev/v1/chat/completions", init)`.
 * Recebe o mesmo `init` (method, headers, body, signal) e devolve uma Response
 * no formato do Lovable.
 */
export async function aiChat(init: RequestInit): Promise<Response> {
  let body: Record<string, unknown> = {};
  try {
    body = JSON.parse(String(init.body ?? "{}"));
  } catch {
    // corpo inválido: deixa o Lovable responder o erro como antes
  }

  const hasLovable = Boolean(Deno.env.get("LOVABLE_API_KEY"));
  const hasGemini = Boolean(Deno.env.get("GEMINI_API_KEY"));

  if (hasLovable && Date.now() >= lovableSkipUntil) {
    try {
      const res = await fetch(LOVABLE_URL, init);
      if (res.ok || !hasGemini || !FALLBACK_STATUS.has(res.status)) return res;
      const txt = await res.text();
      console.warn("[ai-chat] Lovable", res.status, "→ usando Gemini próprio.", txt.slice(0, 120));
      if (res.status === 402) lovableSkipUntil = Date.now() + 10 * 60_000;
    } catch (e) {
      if (isAbort(e) || !hasGemini) throw e;
      console.warn("[ai-chat] Lovable fora do ar → usando Gemini próprio.", e);
    }
  }

  return callGemini(body, init.signal);
}
