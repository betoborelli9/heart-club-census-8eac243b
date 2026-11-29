/**
 * [CAMINHO]: src/lib/sympathy-vote.ts
 * [MÓDULO]: Grava UM time de simpatia no voto original do torcedor (preenche a primeira vaga vazia de sympathy_1..4).
 * Usado pela tela pós-voto (/simpatias) e pelo cartão do painel. No banco só dá para PREENCHER uma vaga vazia:
 * trocar ou apagar uma simpatia já gravada é bloqueado pela trava antifraude — a escolha é definitiva.
 */
import { supabase } from "@/integrations/supabase/client";
import { isValidClubName, persistClubsIfMissing, type ClubSearchResult } from "@/lib/search-clubs";

export const MAX_SYMPATHIES = 4;

export const normClubName = (s: string | null | undefined) =>
  (s || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .trim();

export type SympathyCheck = "ok" | "is_heart" | "already" | "full" | "invalid";

/** Confere ANTES de gravar: clube válido, não é o time do coração, não repetido e ainda há vaga. */
export function checkSympathy(club: ClubSearchResult, heartClubName: string | null, current: string[]): SympathyCheck {
  if (!isValidClubName(club.name)) return "invalid";
  if (heartClubName && normClubName(club.name) === normClubName(heartClubName)) return "is_heart";
  if (current.some((s) => normClubName(s) === normClubName(club.name))) return "already";
  if (current.length >= MAX_SYMPATHIES) return "full";
  return "ok";
}

/** Lê as simpatias já gravadas no voto original. */
export async function loadSympathies(userId: string): Promise<string[]> {
  const { data, error } = await supabase
    .from("votos")
    .select("sympathy_1, sympathy_2, sympathy_3, sympathy_4")
    .eq("user_id", userId)
    .eq("is_original_vote", true)
    .maybeSingle();
  if (error || !data) return [];
  return [data.sympathy_1, data.sympathy_2, data.sympathy_3, data.sympathy_4].filter(Boolean) as string[];
}

/**
 * Grava o clube na primeira vaga vazia. Devolve a lista atualizada (como está no banco).
 * Lança erro se não conseguiu gravar.
 */
export async function saveSympathy(userId: string, club: ClubSearchResult): Promise<string[]> {
  const { data: vote, error: readError } = await supabase
    .from("votos")
    .select("id, sympathy_1, sympathy_2, sympathy_3, sympathy_4")
    .eq("user_id", userId)
    .eq("is_original_vote", true)
    .maybeSingle();
  if (readError || !vote) throw readError ?? new Error("sem_voto");
  const slots = [vote.sympathy_1, vote.sympathy_2, vote.sympathy_3, vote.sympathy_4] as (string | null)[];
  const filled = slots.filter(Boolean) as string[];
  if (filled.some((s) => normClubName(s) === normClubName(club.name))) return filled;
  const free = slots.findIndex((s) => !s);
  if (free === -1) return filled;
  const column = `sympathy_${free + 1}`;
  const { data: updated, error: updateError } = await supabase
    .from("votos")
    .update({ [column]: club.name } as any)
    .eq("id", vote.id)
    .is(column as any, null)
    .select("id");
  if (updateError || !updated || updated.length === 0) throw updateError ?? new Error("nao_salvou");
  if (club.source === "api") await persistClubsIfMissing([club]).catch(() => {});
  return [...filled, club.name];
}
