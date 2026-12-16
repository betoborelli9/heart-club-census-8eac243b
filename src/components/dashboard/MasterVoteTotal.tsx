/**
 * [CAMINHO]: src/components/dashboard/MasterVoteTotal.tsx
 * [MÓDULO]: Total de votos do Heart Club, visível SÓ pro Master Admin (a RPC admin_total_votos recusa os demais).
 * Conta como o censo conta: voto original e aprovado. Atualiza ao abrir e a cada 5 min.
 */
import { useEffect, useState } from "react";
import { ShieldAlert, Vote } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useCanManage } from "@/contexts/AdminAccess";
import { useMasterNewVotes } from "@/hooks/useMasterNewVotes";

type Totals = { total: number; hoje: number; sete_dias: number; clubes: number };

const fmt = (n: number) => n.toLocaleString("pt-BR");

export default function MasterVoteTotal() {
  const manage = useCanManage();
  const [totals, setTotals] = useState<Totals | null>(null);
  const [failed, setFailed] = useState(false);
  const navigate = useNavigate();
  // Botãozinho do Master: verde piscando com voto novo desde a última visita ao painel, vermelho piscando sem voto novo
  const { count: newVotes, markSeen } = useMasterNewVotes();
  const hasNew = (newVotes ?? 0) > 0;
  const pulseLabel = newVotes === null ? "Painel Master" : hasNew ? `${fmt(newVotes)} ${newVotes === 1 ? "voto novo" : "votos novos"}` : "Nenhum voto novo";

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
        <p className="text-[10px] font-black uppercase tracking-widest text-white/40">{manage ? "Painel Master · Só você vê isso" : "Painel Master · somente para ver"} · Votos no Heart Club</p>
      </div>
      {totals ? (
        <>
          <p className="font-display text-[56px] font-extrabold leading-none text-hc-text">
            {fmt(totals.total)} <span className="text-[22px] uppercase text-hc-muted">{totals.total === 1 ? "voto no total" : "votos no total"}</span>
          </p>
          <p className="mt-2 text-[14px] text-hc-text-2">
            Hoje: <b>{fmt(totals.hoje)}</b> · Últimos 7 dias: <b>{fmt(totals.sete_dias)}</b> · Clubes com voto: <b>{fmt(totals.clubes)}</b>
          </p>
          {manage && (
          <button
            type="button"
            onClick={() => {
              markSeen();
              navigate("/admin");
            }}
            data-testid="master-pulse"
            data-state={newVotes === null ? "loading" : hasNew ? "new" : "none"}
            aria-label={`${pulseLabel} — abrir o Painel Master`}
            className={`mt-3.5 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[12px] font-black uppercase italic text-white transition-all duration-300 sm:w-auto ${
              newVotes === null ? "bg-white/10" : hasNew ? "animate-pulse bg-green-600 shadow-[0_0_15px_rgb(var(--cor-green-500)/0.6)]" : "animate-pulse bg-red-600"
            }`}
          >
            <ShieldAlert className="h-4 w-4 flex-none" aria-hidden />
            <span>{pulseLabel}</span>
            <span className="text-white/70">· Painel Master</span>
          </button>
          )}
        </>
      ) : (
        <p className="text-[14px] font-bold text-red-400">Não consegui contar os votos agora. Vou tentar de novo em 5 minutos.</p>
      )}
    </section>
  );
}
