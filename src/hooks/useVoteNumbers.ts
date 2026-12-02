/**
 * [CAMINHO]: src/hooks/useVoteNumbers.ts
 * [MÓDULO]: `useVoteNumbers()` → true quando a tela pode mostrar a quantidade de votos (admin/master, ou censo > 10.000 votos).
 * Enquanto a resposta do banco não chega (ou se falhar) devolve false: na dúvida, esconde o número.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { shouldShowVoteNumbers } from "@/lib/vote-visibility";

const CACHE_KEY = "hc_censo_over";
const CACHE_MS = 10 * 60 * 1000;
let memo: { at: number; value: boolean } | null = null;
let inflight: Promise<boolean> | null = null;

async function censusOver(): Promise<boolean> {
  if (memo && Date.now() - memo.at < CACHE_MS) return memo.value;
  try {
    const raw = sessionStorage.getItem(CACHE_KEY);
    if (raw) {
      const j = JSON.parse(raw);
      if (typeof j?.value === "boolean" && Date.now() - Number(j.at) < CACHE_MS) {
        memo = { at: Number(j.at), value: j.value };
        return j.value;
      }
    }
  } catch {
    /* sem cache */
  }
  inflight ??= (async () => {
    let value = false;
    try {
      const { data, error } = await (supabase as any).rpc("censo_mostra_numeros");
      value = !error && data === true;
    } catch {
      value = false;
    }
    memo = { at: Date.now(), value };
    try {
      sessionStorage.setItem(CACHE_KEY, JSON.stringify(memo));
    } catch {
      /* ok */
    }
    return value;
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

export function useVoteNumbers(): boolean {
  const { user, profile } = useUser() as any;
  const [over, setOver] = useState<boolean | null>(memo && Date.now() - memo.at < CACHE_MS ? memo.value : null);
  useEffect(() => {
    let off = false;
    void censusOver().then((v) => !off && setOver(v));
    return () => {
      off = true;
    };
  }, []);
  return shouldShowVoteNumbers({ censusOver: over, email: user?.email, role: profile?.role });
}

/** Só para testes: limpa a memória do cálculo. */
export function __resetVoteNumbersCache() {
  memo = null;
  inflight = null;
  try {
    sessionStorage.removeItem(CACHE_KEY);
  } catch {
    /* ok */
  }
}
