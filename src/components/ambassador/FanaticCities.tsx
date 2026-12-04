/**
 * FanaticCities.tsx — Ranking público de cidades fanáticas.
 * Cruza votos por cidade com população estimada → Densidade de Torcedores.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Flame } from "lucide-react";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import { useTranslationApp } from "@/hooks/useTranslationApp";

// População estimada (IBGE 2022) para principais cidades — base para densidade
const POPULATION: Record<string, number> = {
  "São Paulo": 11451000, "Rio de Janeiro": 6211000, "Brasília": 2817000, "Salvador": 2418000,
  "Fortaleza": 2428000, "Belo Horizonte": 2315000, "Manaus": 2063000, "Curitiba": 1773000,
  "Recife": 1488000, "Goiânia": 1437000, "Belém": 1303000, "Porto Alegre": 1332000,
  "Guarulhos": 1291000, "Campinas": 1139000, "São Luís": 1037000, "Maceió": 957000,
  "Natal": 751000, "Teresina": 866000, "João Pessoa": 833000, "Cuiabá": 650000,
  "Florianópolis": 537000, "Vitória": 322000, "Aracaju": 602000, "Campo Grande": 916000,
  "Uberlândia": 713000, "Sorocaba": 687000, "Ribeirão Preto": 698000, "Niterói": 481000,
};

type Row = { name: string; votes: number };
type Ranked = Row & { population: number; density: number };

export default function FanaticCities({ limit = 15 }: { limit?: number }) {
  const { t } = useTranslationApp();
  const showNumbers = useVoteNumbers();
  const [data, setData] = useState<Ranked[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      const { data: r } = await supabase.rpc("get_distinct_regions" as any, { p_level: "city" });
      const rows = (r as Row[] | null) ?? [];
      const ranked: Ranked[] = rows
        .map((row) => {
          const pop = POPULATION[row.name] ?? 0;
          const density = pop > 0 ? (row.votes / pop) * 100000 : 0;
          return { ...row, population: pop, density };
        })
        .filter((r) => r.population > 0)
        .sort((a, b) => b.density - a.density)
        .slice(0, limit);
      setData(ranked);
      setLoading(false);
    })();
  }, [limit]);

  if (loading) return <div className="h-[220px] animate-pulse rounded-card-lg bg-hc-surface" data-testid="fanatic-skeleton" aria-busy="true" />;

  const max = Math.max(1, ...data.map((d) => d.density));

  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px]" data-testid="fanatic-cities">
      <h2 className="flex items-center gap-2 font-display text-[22px] font-bold uppercase leading-tight">
        <Flame className="h-5 w-5 flex-none text-hc-orange" aria-hidden /> {t("fanatic_cities.title")}
      </h2>
      <p className="mt-1 text-[14px] text-hc-muted">{t("fanatic_cities.subtitle")}</p>
      {data.length === 0 && <p className="mt-3 text-[14px] text-hc-muted">{t("fanatic_cities.empty")}</p>}
      <ol className="mt-4 grid grid-cols-1 gap-x-8 gap-y-2.5 lg:grid-cols-2">
        {data.map((row, i) => {
          const pct = (row.density / max) * 100;
          return (
            <li key={row.name} className="flex items-center gap-3" data-testid="fanatic-row">
              <span className="grid w-7 flex-none place-items-center text-[17px] leading-none">
                {i < 3 ? ["🥇", "🥈", "🥉"][i] : <span className="text-[14px] font-bold text-hc-muted">{i + 1}º</span>}
              </span>
              <span className="w-[118px] flex-none truncate text-[15px] font-semibold">{row.name}</span>
              <span className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-hc-surface-3">
                <span className="hc-bar hc-in block h-full rounded-full bg-hc-orange" style={{ width: `${Math.max(pct, 4)}%`, ["--i" as any]: i }} />
              </span>
              {/* Regra do dono: número de votos (e a densidade, que revela o número) só quando o censo já pode mostrar */}
              {showNumbers && (
                <span className="w-[76px] flex-none text-right text-[13px] tabular-nums text-hc-muted" data-testid="fanatic-number">
                  {row.density.toFixed(1)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}
