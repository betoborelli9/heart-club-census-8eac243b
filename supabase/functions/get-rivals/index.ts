/**
 * [CAMINHO]: supabase/functions/get-rivals/index.ts
 * [MÓDULO]: Inteligência autônoma de rivalidades + resolução de escudos
 * [DESCRIÇÃO]:
 *  - Consulta cache primeiro, mas valida/gera rivais reais com Gemini + Google Search + Wikipédia.
 *  - Resolve escudos via clubes_cache e API-Football, persistindo rivais canônicos.
 *  - Retorna nomes e detalhes para o dashboard renderizar escudos reais.
 *  - A pesquisa é automática (nunca pesquisada ou há mais de 60 dias) e só ACRESCENTA rivais à lista.
 *  - Uma nova pesquisa nunca desfaz o que já foi confirmado ou decidido nas correções dos torcedores.
 */
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {
  MAX_RIVALS,
  RIVAL_FIELD,
  actionOfField,
  applyRivalChanges,
  canonicalRival,
  mergeRivals,
  sameClub,
  rivalKey,
  searchDue,
  type RivalChange,
} from "../_shared/rivals-review.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") || "";
const SERVICE_ROLE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const LOVABLE_KEY = Deno.env.get("LOVABLE_API_KEY") || "";
const API_FOOTBALL = Deno.env.get("API_FOOTBALL_KEY") || Deno.env.get("FOOTBALL_API_KEY") || "";

const HITS = new Map<string, number[]>();

type RivalCandidate = {
  name: string;
  canonical_name?: string | null;
  rivalry_name?: string | null;
  scope?: "local" | "regional" | "national" | "international" | string;
  evidence_urls?: string[];
  confidence?: number;
};

type RivalDetail = {
  name: string;
  logo: string | null;
  city: string | null;
  country: string | null;
  source: "cache" | "api" | "missing";
};

function rateLimited(ip: string, limit = 30, windowMs = 60_000): boolean {
  const now = Date.now();
  const arr = (HITS.get(ip) || []).filter((t) => now - t < windowMs);
  arr.push(now);
  HITS.set(ip, arr);
  return arr.length > limit;
}

function norm(value: unknown): string {
  return String(value || "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(fc|ec|ac|cf|sc|club|clube|futebol|football|sociedade|associacao|associação)\b/g, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cleanName(value: unknown): string {
  return String(value || "").replace(/\s+/g, " ").trim().slice(0, 120);
}

function extractJsonObject(text: string): any | null {
  const clean = String(text || "").replace(/```json\s*/gi, "").replace(/```/g, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start === -1 || end === -1 || end <= start) return null;
  const slice = clean.slice(start, end + 1);
  try {
    return JSON.parse(slice);
  } catch {
    try {
      return JSON.parse(slice.replace(/,\s*}/g, "}").replace(/,\s*]/g, "]"));
    } catch {
      return null;
    }
  }
}

async function apiFootballSearch(query: string): Promise<RivalDetail | null> {
  if (!API_FOOTBALL || !query) return null;
  try {
    const res = await fetch(`https://v3.football.api-sports.io/teams?search=${encodeURIComponent(query)}`, {
      headers: { "x-apisports-key": API_FOOTBALL },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const teams = Array.isArray(json?.response) ? json.response : [];
    if (!teams.length) return null;

    const target = norm(query);
    const ranked = teams
      .map((item: any) => {
        const team = item?.team || {};
        const venue = item?.venue || {};
        const n = norm(team.name);
        let score = 0;
        if (n === target) score += 100;
        if (n.includes(target) || target.includes(n)) score += 40;
        if (team.logo) score += 20;
        if (team.national === false) score += 10;
        return { item, score };
      })
      .sort((a: any, b: any) => b.score - a.score);

    const best = ranked[0]?.item;
    const team = best?.team || {};
    const venue = best?.venue || {};
    if (!team?.name) return null;

    return {
      name: cleanName(team.name),
      logo: team.logo || null,
      city: venue.city || null,
      country: team.country || null,
      source: "api",
    };
  } catch (err) {
    console.error("[get-rivals] API-Football search error:", (err as Error).message);
    return null;
  }
}

async function wikipediaLogoSearch(query: string): Promise<RivalDetail | null> {
  const title = encodeURIComponent(cleanName(query).replace(/\s+/g, "_"));
  try {
    const res = await fetch(`https://pt.wikipedia.org/api/rest_v1/page/summary/${title}`, {
      headers: { "User-Agent": "HeartClub/1.0 (escudos@heartclubapp.com)" },
    });
    if (!res.ok) return null;
    const json = await res.json();
    const logo = json?.thumbnail?.source || json?.originalimage?.source || null;
    if (!logo || !/upload\.wikimedia\.org/i.test(String(logo))) return null;

    return {
      name: cleanName(json?.title || query),
      logo,
      city: null,
      country: null,
      source: "api",
    };
  } catch (err) {
    console.error("[get-rivals] Wikipedia logo error:", (err as Error).message);
    return null;
  }
}

async function resolveRivalDetail(admin: any, rivalName: string): Promise<RivalDetail> {
  const requested = cleanName(rivalName);
  const { data: exact } = await admin
    .from("clubes_cache")
    .select("nome, escudo_url, cidade, pais")
    .ilike("nome", requested)
    .maybeSingle();

  if (exact?.escudo_url) {
    return {
      name: exact.nome || requested,
      logo: exact.escudo_url,
      city: exact.cidade || null,
      country: exact.pais || null,
      source: "cache",
    };
  }

  // Resultado de busca só vale se for o mesmo clube (nunca um de nome parecido).
  const match = (d: RivalDetail | null) => (d?.logo && sameClub(d.name, requested) ? d : null);
  const api = match(await apiFootballSearch(requested)) || match(await wikipediaLogoSearch(requested));
  if (api) {
    await admin.from("clubes_cache").upsert(
      {
        nome: api.name,
        nome_curto: api.name,
        cidade: api.city || "Não informado",
        pais: api.country || "Não informado",
        escudo_url: api.logo,
        atualizado_em: new Date().toISOString(),
      },
      { onConflict: "nome" },
    );
    return api;
  }

  if (exact?.nome) {
    return {
      name: exact.nome,
      logo: exact.escudo_url || null,
      city: exact.cidade || null,
      country: exact.pais || null,
      source: "missing",
    };
  }

  return { name: requested, logo: null, city: null, country: null, source: "missing" };
}

function filterCandidates(candidates: RivalCandidate[], clubName: string): string[] {
  const seen = new Set<string>();
  const normalizedClub = norm(clubName);
  const clean = candidates
    .map((r) => ({
      ...r,
      name: cleanName(r.canonical_name || r.name),
      confidence: Number(r.confidence || 0),
      evidence_urls: Array.isArray(r.evidence_urls) ? r.evidence_urls : [],
    }))
    .filter((r) => r.name && norm(r.name) !== normalizedClub)
    .filter((r) => {
      const hasRivalryLabel = Boolean(cleanName(r.rivalry_name));
      const hasWiki = r.evidence_urls.some((url) => /wikipedia\.org|wikidata\.org/i.test(String(url)));
      const strongConfidence = r.confidence >= 0.78;
      return strongConfidence && (hasRivalryLabel || hasWiki || r.confidence >= 0.88);
    })
    .sort((a, b) => {
      const scopeWeight = (scope: string | undefined) =>
        scope === "local" ? 4 : scope === "regional" ? 3 : scope === "national" ? 2 : scope === "international" ? 1 : 0;
      return scopeWeight(b.scope) - scopeWeight(a.scope) || Number(b.confidence) - Number(a.confidence);
    });

  // Locais primeiro (ordenação acima), mas ninguém fica de fora por ser de outro estado.
  for (const rival of clean) {
    const key = norm(rival.name);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    if (seen.size >= MAX_RIVALS) break;
  }

  return Array.from(seen)
    .map((key) => clean.find((r) => norm(r.name) === key)?.name)
    .filter(Boolean) as string[];
}

async function aiFetchRivals(clubName: string, country?: string | null, city?: string | null, known: string[] = []): Promise<string[]> {
  if (!LOVABLE_KEY) return [];
  const ctx = [city && `cidade: ${city}`, country && `país: ${country}`].filter(Boolean).join("; ");
  const prompt = `Você é o pesquisador sênior oficial de rivalidades históricas do futebol mundial do Heart Club. Sua reputação exige PRECISÃO ABSOLUTA — zero invenção.

CLUBE CONSULTADO: ${clubName}${ctx ? ` (${ctx})` : ""}
JÁ CADASTRADOS: ${known.join("; ") || "(nenhum)"}
Quando um rival que você encontrar for um dos já cadastrados, repita em "canonical_name" EXATAMENTE o texto cadastrado. Procure com atenção os que estão faltando.

OBJETIVO: identificar os rivais REAIS, consagrados e documentados desse clube — em qualquer país, divisão ou era.

PROCESSO OBRIGATÓRIO (siga em ordem):
1. Confirme primeiro a IDENTIDADE do clube: cidade, estado, país, divisão, fundação. Se houver homônimos (ex.: América-MG vs América-RN vs América-RJ), use o contexto fornecido para desambiguar.
2. Pesquise no Google em português, inglês e espanhol simultaneamente. Termos: "rivalidade", "clássico", "derby", "rivalry", "clásico", "arquirrival", "maior rival", "biggest rival".
3. Confirme cada rival em pelo menos UMA destas fontes confiáveis:
   • Wikipedia (página de rivalidade, derby ou clássico)
   • Wikidata
   • Site oficial do clube
   • Federação/liga oficial (CBF, FIFA, UEFA, CONMEBOL, FA, RFEF, etc.)
   • Globo Esporte, ESPN, BBC Sport, Marca, AS, Olé, Goal.com
4. Comece pelos derbies LOCAIS (mesma cidade) e REGIONAIS (mesmo estado) e inclua TAMBÉM os rivais ferrenhos de outros estados ou países, mesmo que já existam rivais locais. Vale rivalidade antiga ou recente, desde que seja amplamente reconhecida e documentada pela imprensa (ex.: Flamengo x Palmeiras, disputando títulos nos últimos anos).
5. NUNCA invente rival com base em: tamanho de torcida, polêmica em rede social, jogo isolado ou tabela atual. Rivalidade de fora precisa ser notória; na dúvida, não inclua.
6. Clubes pequenos da mesma cidade SÓ entram se houver clássico oficial documentado (com nome próprio do clássico).
7. Se o clube for muito pequeno/desconhecido e não houver fontes sólidas, retorne lista VAZIA. É melhor vazio do que errado.

VALIDAÇÃO ANTI-ERRO (exemplos de referência absolutos):
• Flamengo → Fluminense (Fla-Flu), Vasco (Clássico dos Milhões), Botafogo (Clássico da Rivalidade), Palmeiras (rivalidade nacional recente), Atlético-MG (rivalidade nacional histórica).
• Vasco da Gama → Flamengo, Fluminense, Botafogo. NUNCA Corinthians.
• Corinthians → Palmeiras (Derby Paulista), São Paulo (Majestoso), Santos (Clássico Alvinegro).
• Palmeiras → Corinthians, São Paulo (Choque-Rei), Santos (Clássico da Saudade), Flamengo (rivalidade nacional recente).
• Atlético-MG → Cruzeiro (Clássico Mineiro), América-MG (Clássico das Multidões), Flamengo (rivalidade nacional histórica).
• Goiás → Vila Nova (Clássico Goianiense), Atlético-GO, Goiânia.
• Vila Nova-GO → Goiás, Atlético-GO, Goiânia. NUNCA Anápolis sem documentação.
• Atlético-GO → Goiás, Vila Nova, Goiânia.
• Bahia → Vitória (Ba-Vi). 
• Sport → Náutico (Clássico dos Clássicos), Santa Cruz.
• Ceará → Fortaleza (Clássico-Rei).
• Grêmio → Internacional (Gre-Nal).
• Athletico-PR → Coritiba (Atletiba).
• Real Madrid → Barcelona (El Clásico), Atlético de Madrid (Derbi madrileño).
• Boca Juniors → River Plate (Superclásico).
• Celtic → Rangers (Old Firm).
• Manchester United → Liverpool, Manchester City, Leeds.
• Galatasaray → Fenerbahçe (Kıtalar Arası Derbi), Beşiktaş.
• Inter → Milan (Derby della Madonnina), Juventus (Derby d'Italia).
• Roma → Lazio (Derby della Capitale).

SAÍDA: APENAS JSON puro (sem markdown, sem comentários), com TODOS os rivais ferrenhos e documentados, em ordem de importância (não deixe nenhum de fora; lista vazia se não houver).
Cada candidato precisa ter nome canônico, nome do clássico/rivalidade quando houver, escopo, urls de evidência e confiança 0-1.
Confiança mínima aceitável: 0.80. Abaixo disso, NÃO inclua.
{
  "rivals": [
    {
      "name": "Nome popular do rival",
      "canonical_name": "Nome canônico usado por APIs esportivas",
      "rivalry_name": "Nome do clássico/derby ou null",
      "scope": "local|regional|national|international",
      "evidence_urls": ["https://..."],
      "confidence": 0.0
    }
  ]
}`;

  const callModel = async (model: string) => {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${LOVABLE_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model,
        messages: [{ role: "user", content: prompt }],
        tools: [{ type: "google_search" }],
        temperature: 0,
      }),
    });
    if (!res.ok) {
      console.error(`[get-rivals] AI ${model} error:`, res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = await res.json();
    return extractJsonObject(data?.choices?.[0]?.message?.content || "");
  };

  try {
    // 1ª tentativa: Pro (máxima precisão).
    let parsed = await callModel("google/gemini-2.5-pro");
    let candidates: RivalCandidate[] = Array.isArray(parsed?.rivals) ? parsed.rivals : [];
    let filtered = filterCandidates(candidates, clubName);

    // Fallback Flash apenas se Pro falhou completamente (rate limit / 5xx / parse falhou).
    if (!filtered.length && !candidates.length) {
      parsed = await callModel("google/gemini-2.5-flash");
      candidates = Array.isArray(parsed?.rivals) ? parsed.rivals : [];
      filtered = filterCandidates(candidates, clubName);
    }
    return filtered;
  } catch (e) {
    console.error("[get-rivals] AI exception:", e);
    return [];
  }
}

/** Inclusões e retiradas já aprovadas para este clube, da mais antiga para a mais nova. */
async function approvedChanges(admin: any, clubName: string): Promise<RivalChange[]> {
  const { data } = await admin
    .from("club_corrections")
    .select("field_name, suggested_value")
    .ilike("clube_nome", clubName)
    .eq("status", "applied")
    .in("field_name", [RIVAL_FIELD.incluir, RIVAL_FIELD.retirar])
    .order("created_at", { ascending: true });
  return (data || []).map((r: any) => ({ action: actionOfField(r.field_name)!, name: String(r.suggested_value || "") }));
}

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });

  try {
    const ip = req.headers.get("x-forwarded-for") || "anon";
    if (rateLimited(ip)) {
      return new Response(JSON.stringify({ error: "rate_limited" }), {
        status: 429,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const body = await req.json().catch(() => ({}));
    const clubName = cleanName(body?.club_name);
    const country = body?.country ? cleanName(body.country) : null;

    if (!clubName || clubName.length > 120) {
      return new Response(JSON.stringify({ error: "invalid_input" }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const admin = createClient(SUPABASE_URL, SERVICE_ROLE);
    const { data: row } = await admin
      .from("clubes_cache")
      .select("id, rivais, rivais_pesquisados_em, pais, cidade, estadio_cidade")
      .ilike("nome", clubName)
      .maybeSingle();

    const cityCtx = row?.cidade || row?.estadio_cidade || null;
    const clubCountry = country || row?.pais || null;
    const asRegistered = (name: string) => canonicalRival(name, clubCountry);
    const stored: string[] = Array.isArray(row?.rivais) ? mergeRivals(row.rivais.filter(Boolean).map(asRegistered), []) : [];
    let rivals = stored;
    let source = rivals.length ? "cache" : "empty";

    if (!stored.length || searchDue(row?.rivais_pesquisados_em)) {
      const found = (await aiFetchRivals(clubName, clubCountry, cityCtx, stored)).map(asRegistered);
      const approved = (await approvedChanges(admin, clubName)).map((c) => ({ ...c, name: asRegistered(c.name) }));
      rivals = applyRivalChanges(mergeRivals(stored, found), approved);
      source = !rivals.length ? "empty" : found.length ? "ai_validated" : "cache";
      // Pesquisa sem resultado (falha) não marca a data: tenta de novo na próxima visita.
      if (row?.id && found.length > 0) {
        const now = new Date().toISOString();
        await admin.from("clubes_cache").update({ rivais: rivals, rivais_pesquisados_em: now, atualizado_em: now }).eq("id", row.id);
      }
    }

    const resolved = await Promise.all(rivals.map((name) => resolveRivalDetail(admin, name)));
    // Dois jeitos de escrever o mesmo clube (mesmo nome ou mesmo escudo) viram um só.
    const rivalDetails = resolved.filter(
      (r, i) => resolved.findIndex((o) => rivalKey(o.name) === rivalKey(r.name) || (!!r.logo && o.logo === r.logo)) === i,
    );
    const canonicalRivals = rivalDetails.map((r) => r.name).filter(Boolean).slice(0, MAX_RIVALS);

    if (row?.id && canonicalRivals.length && canonicalRivals.join("|") !== rivals.join("|")) {
      await admin.from("clubes_cache").update({ rivais: canonicalRivals, atualizado_em: new Date().toISOString() }).eq("id", row.id);
    }

    return new Response(JSON.stringify({ rivals: canonicalRivals, rivalDetails, source }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("[get-rivals] fatal:", e);
    return new Response(JSON.stringify({ error: "internal" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
