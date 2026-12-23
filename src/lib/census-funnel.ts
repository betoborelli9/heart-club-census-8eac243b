/**
 * [CAMINHO]: src/lib/census-funnel.ts
 * [MÓDULO]: Medição da ficha do censo: em cada etapa, quantos viram, responderam ou pularam, e quantos chegaram ao fim.
 * Grava só a etapa e a ação (nunca a resposta), uma vez por torcedor. Qualquer erro é engolido: medir nunca atrapalha a tela.
 */
import { supabase } from "@/integrations/supabase/client";
import type { CensusStepId } from "@/lib/profile-completion";

export function trackCensus(step: CensusStepId | "fim", action: "viu" | "respondeu" | "pulou"): void {
  try {
    void Promise.resolve((supabase as any).rpc("registrar_passo_censo", { p_etapa: step, p_acao: action })).then(
      () => undefined,
      () => undefined,
    );
  } catch {
    /* nunca atrapalha a tela */
  }
}
