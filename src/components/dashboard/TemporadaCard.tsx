/**
 * [CAMINHO]: src/components/dashboard/TemporadaCard.tsx
 * [MÓDULO]: "Temporada" do Painel (visual novo): gols marcados, gols sofridos, vitórias e aproveitamento do time na competição com jogos
 * mais recente (da classificação que o site já guarda). Sem dado de temporada (clube sem campeonato), o cartão não aparece.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";

export type Temporada = { liga: string; temporada: number; jogos: number; vitorias: number; gols_pro: number; gols_contra: number; pontos: number };

/** Aproveitamento em % (pontos ganhos ÷ pontos possíveis, 3 por jogo). */
export function aproveitamento(pontos: number, jogos: number): number | null {
  if (!jogos || jogos <= 0) return null;
  return Math.max(0, Math.min(100, Math.round((pontos / (jogos * 3)) * 100)));
}

export default function TemporadaCard({ teamId, accent }: { teamId?: number | null; accent: string }) {
  const { t } = useTranslationApp();
  const [data, setData] = useState<Temporada | null>(null);

  useEffect(() => {
    if (!teamId) {
      setData(null);
      return;
    }
    let off = false;
    void (async () => {
      try {
        const { data: d } = await (supabase as any).rpc("temporada_do_time", { p_team: teamId });
        if (!off) setData(d && typeof d === "object" && Number(d.jogos) > 0 ? (d as Temporada) : null);
      } catch {
        if (!off) setData(null);
      }
    })();
    return () => {
      off = true;
    };
  }, [teamId]);

  if (!data) return null;
  const ap = aproveitamento(data.pontos, data.jogos);
  const items = [
    { label: t("painel.season_goals_for"), value: String(data.gols_pro) },
    { label: t("painel.season_goals_against"), value: String(data.gols_contra) },
    { label: t("painel.season_wins"), value: String(data.vitorias) },
    ...(ap !== null ? [{ label: t("painel.season_rate"), value: `${ap}%` }] : []),
  ];
  return (
    <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4" data-testid="temporada-card">
      <h2 className="text-lg font-black uppercase">📊 {t("painel.season_title")}</h2>
      <p className="mt-0.5 text-sm text-white/55">{data.liga} · {data.temporada}</p>
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        {items.map((i) => (
          <div key={i.label} className="rounded-2xl border border-white/10 bg-black/60 px-3 py-3 text-center" data-testid="season-stat">
            <p className="text-3xl font-black leading-none" style={{ color: accent }}>{i.value}</p>
            <p className="mt-1 text-[11px] font-bold uppercase text-white/60">{i.label}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
