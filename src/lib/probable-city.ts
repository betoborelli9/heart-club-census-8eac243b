/**
 * [CAMINHO]: src/lib/probable-city.ts
 * [MÓDULO]: Grava a cidade que o sistema achou pela internet, ANTES de o torcedor responder (decisão do Beto, 23/12/2026):
 * se ele desistir, a cidade já ficou. Fica como "a confirmar" (address_confirmed continua falso) até o Sim ou o Não.
 * Nunca mexe em cidade confirmada — a trava está no próprio pedido ao banco. No 4G/5G, que erra mais, só preenche se estiver vazia.
 */
import { supabase } from "@/integrations/supabase/client";
import type { IpAudit } from "@/lib/address";

export type ProbableCity = Pick<IpAudit, "cidade" | "estado" | "pais" | "lat" | "lng" | "movel">;

export async function saveProbableCity(userId: string, geo: ProbableCity | null): Promise<boolean> {
  if (!userId || !geo?.cidade) return false;
  const place = { cidade: geo.cidade, estado: geo.estado };
  try {
    let q = supabase
      .from("profiles")
      .update({ ...place, latitude: geo.lat, longitude: geo.lng, ...(geo.pais ? { pais: geo.pais } : {}) })
      .eq("id", userId)
      .not("address_confirmed", "is", true);
    if (geo.movel) q = q.or("cidade.is.null,cidade.eq.");
    const { data, error } = await q.select("id");
    if (error) throw error;
    if (!data?.length) return false; // já confirmada (ou já tinha cidade): o voto também não é tocado
    const vote = await supabase
      .from("votos")
      .update({ ...place, voto_lat: geo.lat, voto_lng: geo.lng })
      .eq("user_id", userId)
      .eq("is_original_vote", true);
    if (vote.error) throw vote.error;
    return true;
  } catch (e) {
    console.warn("[CIDADE] não gravou", e);
    return false;
  }
}
