/**
 * [CAMINHO]: src/lib/club-link.ts
 * [MÓDULO]: Link curto e fixo de votação de um clube (QR Code em ingresso, cartaz, banner):
 *   votenoseutime.com.br/time/crac-10671 → abre /entrar com o CRAC já escolhido (escudo, Google e e-mail na tela).
 * O número é o código do clube na API-Football (não muda). Clube sem esse código usa "c" + número do nosso cadastro.
 * O link vai para material IMPRESSO: o formato não pode mudar nunca. Link que não acha o clube cai na busca normal.
 */
import { supabase } from "@/integrations/supabase/client";
import { mapCacheRow, stripAccents, type ClubSearchResult } from "@/lib/search-clubs";

export const clubSlug = (name: string) => stripAccents(name).replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");

export type ClubLinkTarget = { apiId?: number; cacheId?: number; slug: string };

/** "crac-10671" → código 10671; "trem-c12" → cadastro 12; "crac" → só o nome. Texto estranho → null. */
export function parseClubLink(raw: string | null | undefined): ClubLinkTarget | null {
  const value = clubSlug((raw || "").slice(0, 120));
  if (!value) return null;
  const hit = value.match(/^(?:(.*)-)?(c?)(\d{1,9})$/);
  if (hit) {
    const n = Number(hit[3]);
    if (n > 0) return { slug: hit[1] || "", ...(hit[2] ? { cacheId: n } : { apiId: n }) };
  }
  return { slug: value };
}

/** Caminho do link de votação do clube. */
export function clubVotePath(club: { name: string; id?: string | number; api_id?: number | null }): string {
  return `/time/${clubSlug(club.name)}-${club.api_id ? club.api_id : `c${club.id}`}`;
}

/** Acha o clube do link no cadastro. Null se não existir ou se o nome sozinho servir para mais de um clube. */
export async function findClubByLink(raw: string | null | undefined): Promise<ClubSearchResult | null> {
  const target = parseClubLink(raw);
  if (!target) return null;
  const table = () => supabase.from("clubes_cache").select("*");
  if (target.apiId || target.cacheId) {
    const { data } = await (target.apiId
      ? table().eq("api_id", String(target.apiId) as never)
      : table().eq("id", target.cacheId as never)
    ).limit(1);
    if (data?.[0]) return mapCacheRow(data[0]);
  }
  if (target.slug.length < 3) return null;
  const { data } = await table().ilike("nome", target.slug.replace(/-/g, "%")).limit(20);
  const same = (data || []).filter((c: { nome: string }) => clubSlug(c.nome) === target.slug);
  return same.length === 1 ? mapCacheRow(same[0]) : null;
}
