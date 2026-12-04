/**
 * [CAMINHO]: src/lib/open-club.ts
 * [MÓDULO]: Endereço da Página do clube (/clube/:id?liga=&temp=) para um clube escolhido numa busca.
 * Mesma lógica da busca da própria Página do clube: pergunta à função league-standings o código do time e o campeonato
 * principal dele. Só leitura. Devolve null se não achar (a tela mostra "não encontramos jogos desse clube").
 */
import { supabase } from "@/integrations/supabase/client";
import { pickMainCompetition } from "@/lib/main-competition";

export async function clubPagePath(c: { name: string; api_id?: number | null }, tab = "jogos"): Promise<string | null> {
  const { data: ls } = await supabase.functions.invoke("league-standings", { body: c.api_id ? { clubName: c.name, teamId: c.api_id } : { clubName: c.name } });
  const id = (ls as any)?.team?.id;
  const comp = pickMainCompetition((((ls as any)?.competitions || []) as any[]));
  if (!id || !comp) return null;
  return `/clube/${id}?liga=${comp.leagueId}&temp=${comp.season}&aba=${tab}`;
}
