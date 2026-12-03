/**
 * [CAMINHO]: src/hooks/useMySympathies.ts
 * [MÓDULO]: As (até 4) simpatias do torcedor, lidas do voto original. No teste do Master, vêm da simulação ("torcedor novo").
 * Só leitura: nada é gravado aqui.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { getSimSympathies, SIM_EVENT } from "@/lib/sim-fan";

export function useMySympathies(): string[] {
  const { user, simActive } = useUser() as any;
  const [list, setList] = useState<string[]>([]);
  const uid = user?.id as string | undefined;

  useEffect(() => {
    if (!uid) {
      setList([]);
      return;
    }
    if (simActive) {
      setList(getSimSympathies());
      const onSim = () => setList(getSimSympathies());
      window.addEventListener(SIM_EVENT, onSim);
      return () => window.removeEventListener(SIM_EVENT, onSim);
    }
    let off = false;
    void (async () => {
      try {
        const { data } = await supabase
          .from("votos")
          .select("sympathy_1, sympathy_2, sympathy_3, sympathy_4")
          .eq("user_id", uid)
          .eq("is_original_vote", true)
          .maybeSingle();
        if (!off && data) setList([data.sympathy_1, data.sympathy_2, data.sympathy_3, data.sympathy_4].filter(Boolean) as string[]);
      } catch {
        /* sem simpatias */
      }
    })();
    return () => {
      off = true;
    };
  }, [uid, simActive]);

  return list;
}
