/**
 * [CAMINHO]: src/components/dashboard/MasterVoteTotal.tsx
 * [MÓDULO]: Total de votos do Heart Club, visível SÓ pro Master Admin (a RPC admin_total_votos recusa os demais).
 * Conta como o censo conta: voto original e aprovado. Atualiza ao abrir e a cada 5 min.
 */
import { useEffect, useState } from "react";
import { Vote } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

type Totals = { total: number; hoje: number; sete_dias: number; clubes: number };

const fmt = (n: number) => n.toLocaleString("pt-BR");

export default function MasterVoteTotal() {
  const [totals, setTotals] = useState<Totals | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    const load = async () => {
      const { data, error } = await (supabase as any).rpc("admin_total_votos");
      if (!alive) return;
      const ok = !error && !!data && typeof data.total === "number";
      setFailed(!ok);
      if (ok) setTotals(data as Totals);
    };
    void load();
    const id = setInterval(() => void load(), 5 * 60_000);
    return () => {
      alive = false;
      clearInterval(id);
    };
  }, []);

  if (!totals && !failed) return null;

  return (
    <section className="fade-in rounded-[28px] border border-hc-orange/40 bg-[#0b0b0b] p-5" data-testid="master-total-votos">
      <div className="mb-2 flex items-center gap-2">
        <Vote className="h-5 w-5 text-hc-orange" aria-hidden />
        <p className="text-[10px] font-black uppercase tracking-widest text-white/40">Painel Master · Só você vê isso · Votos no Heart Club</p>
      </div>
      {totals ? (
        <>
          <p className="font-display text-[56px] font-extrabold leading-none text-hc-text">
            {fmt(totals.total)} <span className="text-[22px] uppercase text-hc-muted">{totals.total === 1 ? "voto no total" : "votos no total"}</span>
          </p>
          <p className="mt-2 text-[14px] text-hc-text-2">
            Hoje: <b>{fmt(totals.hoje)}</b> · Últimos 7 dias: <b>{fmt(totals.sete_dias)}</b> · Clubes com voto: <b>{fmt(totals.clubes)}</b>
          </p>
        </>
      ) : (
        <p className="text-[14px] font-bold text-red-400">Não consegui contar os votos agora. Vou tentar de novo em 5 minutos.</p>
      )}
    </section>
  );
}
