/**
 * [CAMINHO]: src/hooks/useMasterNewVotes.ts
 * [MÓDULO]: Sinal de votos novos para o Master Admin (o "botãozinho" que pisca verde com voto novo e vermelho sem voto).
 * Conta os votos criados depois da última visita ao painel (localStorage "master_admin_last_seen", o mesmo marcador do
 * botão do banner antigo), pela RPC count_votes_since (SECURITY DEFINER, só o e-mail master). Confere a cada 30 s.
 * count = null enquanto ainda não houve resposta (o botão fica neutro, nunca vermelho de mentira).
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const KEY = "master_admin_last_seen";

export function useMasterNewVotes() {
  const [count, setCount] = useState<number | null>(null);

  useEffect(() => {
    let cancelled = false;
    const check = async () => {
      let lastSeen: string | null = null;
      try {
        lastSeen = localStorage.getItem(KEY);
      } catch {
        /* sem armazenamento: usa as últimas 24 h */
      }
      const since = lastSeen || new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
      const { data, error } = await (supabase as any).rpc("count_votes_since", { p_since: since });
      if (error || cancelled) return;
      setCount(Math.max(0, Number(data ?? 0) || 0));
    };
    void check();
    const id = setInterval(() => void check(), 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, []);

  /** Marca que o master viu o painel agora: zera o sinal (vira vermelho até entrar voto novo). */
  const markSeen = useCallback(() => {
    try {
      localStorage.setItem(KEY, new Date().toISOString());
    } catch {
      /* ignora */
    }
    setCount(0);
  }, []);

  return { count, markSeen };
}
