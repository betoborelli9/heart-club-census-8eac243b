/**
 * [CAMINHO]: src/components/dashboard/MasterEntryFunnel.tsx
 * [MÓDULO]: "Entradas no site" — por dia: quantos abriram o site (e quantos vieram de dentro do Instagram), quantos
 * tocaram num time, no Google e quantos votaram, com a porcentagem que virou voto. SÓ o Master vê; o banco
 * (função master_funil_diario) só responde para o e-mail do dono.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { DoorOpen } from "lucide-react";

type Row = {
  dia: string;
  abriram: number;
  abriram_instagram: number;
  tocaram_time: number;
  tocaram_google: number;
  votaram: number;
};

const rpc = supabase.rpc.bind(supabase) as unknown as (
  fn: string,
  args?: Record<string, unknown>,
) => Promise<{ data: Row[] | null; error: unknown }>;

const fmtDia = (d: string) => {
  const [y, m, day] = d.split("-");
  return y && m && day ? `${day}/${m}` : d;
};

const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

export default function MasterEntryFunnel() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const { data, error } = await rpc("master_funil_diario", { dias: 14 });
        if (!off && !error && Array.isArray(data)) setRows(data);
      } catch {
        /* sem os números: o resto do painel continua */
      }
    })();
    return () => {
      off = true;
    };
  }, []);

  if (!rows || rows.length === 0) return null;

  const total = rows.reduce(
    (acc, r) => ({ abriram: acc.abriram + r.abriram, votaram: acc.votaram + r.votaram }),
    { abriram: 0, votaram: 0 },
  );

  return (
    <section className="mb-4 rounded-2xl border border-primary/30 bg-card p-4" data-testid="master-entry-funnel">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 text-[11px] font-black uppercase italic tracking-widest text-white">
          <DoorOpen className="h-4 w-4 text-primary" /> Entradas no site
        </p>
        <p className="text-[10px] text-white/50">
          14 dias: {total.abriram} entraram · {total.votaram} votaram · {pct(total.votaram, total.abriram)}
        </p>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-[11px]">
          <thead>
            <tr className="text-[9px] uppercase tracking-wider text-white/50">
              <th className="py-1 text-left">Dia</th>
              <th className="py-1 text-right">Entraram</th>
              <th className="py-1 text-right">Pelo Insta</th>
              <th className="py-1 text-right">Tocaram no time</th>
              <th className="py-1 text-right">Google</th>
              <th className="py-1 text-right">Votaram</th>
              <th className="py-1 text-right">% voto</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.dia} className="border-t border-white/5">
                <td className="py-1.5 font-bold">{fmtDia(r.dia)}</td>
                <td className="py-1.5 text-right">{r.abriram}</td>
                <td className="py-1.5 text-right text-white/60">{r.abriram_instagram}</td>
                <td className="py-1.5 text-right">{r.tocaram_time}</td>
                <td className="py-1.5 text-right">{r.tocaram_google}</td>
                <td className="py-1.5 text-right font-black text-primary">{r.votaram}</td>
                <td className="py-1.5 text-right">{pct(r.votaram, r.abriram)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-[9px] text-white/40">Só você vê. Cada pessoa conta uma vez por dia em cada passo.</p>
    </section>
  );
}
