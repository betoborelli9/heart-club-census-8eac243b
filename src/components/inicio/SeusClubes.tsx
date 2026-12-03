/**
 * [CAMINHO]: src/components/inicio/SeusClubes.tsx
 * [MÓDULO]: "SEUS CLUBES" do Início (mockup aprovado, tela 04): time do coração (borda laranja, "Coração") + simpatias
 * ("Simpatia") + vaga tracejada "Adicionar simpatia" enquanto houver vaga (até 4, escolha definitiva — a tela /simpatias pede
 * confirmação antes de gravar). Com onSelect (torcedor), tocar num clube troca o Início para ele (borda laranja no escolhido);
 * sem onSelect (Master), abre a Página do clube.
 * Celular: cartões em grade de 3. Computador: faixa com título à esquerda e pílulas.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Loader2, Plus } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useOpenClub } from "@/hooks/useOpenClub";
import { ClubLogo } from "@/components/ClubLogo";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

type Row = { nome: string; escudo_url: string | null; api_id: string | number | null };
export const MAX_SYMPATHIES = 4;

export function SeusClubes({
  heartName,
  sympathies,
  canAdd,
  selected,
  onSelect,
}: {
  heartName?: string | null;
  sympathies: string[];
  canAdd: boolean;
  selected?: string | null;
  onSelect?: (name: string, apiId: number | null) => void;
}) {
  const { t } = useTranslationApp();
  const navigate = useNavigate();
  const { openClub, busy, msg } = useOpenClub();
  const [rows, setRows] = useState<Record<string, Row>>({});
  const names = [heartName, ...sympathies].filter((n): n is string => !!n);
  const key = names.join("|");
  const free = Math.max(0, MAX_SYMPATHIES - sympathies.length);

  useEffect(() => {
    if (!names.length) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await (supabase as any).from("clubes_cache").select("nome, escudo_url, api_id").in("nome", names);
        if (off || !Array.isArray(data)) return;
        const m: Record<string, Row> = {};
        for (const r of data as Row[]) if (!m[r.nome] || (!m[r.nome].api_id && r.api_id)) m[r.nome] = r;
        setRows(m);
      } catch {
        /* escudos aparecem pelo nome */
      }
    })();
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  if (!names.length) return null;

  const sub = free === 0 ? t("inicio.slots_full") : free === 1 ? t("inicio.slots_left_one") : t("inicio.slots_left_many", { count: free });
  const showAdd = canAdd && free > 0;

  return (
    <section className="lg:flex lg:items-center lg:gap-8 lg:rounded-card-lg lg:border lg:border-white/[.07] lg:bg-hc-surface lg:px-10 lg:py-9" data-testid="seus-clubes">
      <div className="lg:w-[330px] lg:flex-none">
        <h2 className="font-display text-[26px] font-bold uppercase lg:text-[30px]">{t("inicio.my_clubs")}</h2>
        <p className="mt-1 text-[15px] text-hc-muted lg:text-base">{sub}</p>
      </div>
      <ul className="mt-4 grid grid-cols-3 gap-2.5 lg:mt-0 lg:flex lg:flex-1 lg:flex-wrap lg:justify-end lg:gap-3">
        {names.map((n, i) => {
          const heart = i === 0;
          const on = selected ? n === selected : heart;
          const apiId = Number(rows[n]?.api_id) > 0 ? Number(rows[n]?.api_id) : null;
          return (
            <li key={n}>
              <button
                type="button"
                onClick={() => (onSelect ? onSelect(n, apiId) : openClub({ name: n, api_id: rows[n]?.api_id ?? null }))}
                aria-pressed={onSelect ? on : undefined}
                className={cn(
                  "hc-press flex h-[118px] w-full flex-col items-center justify-center gap-1.5 rounded-[18px] bg-hc-surface px-2 text-center lg:h-[80px] lg:w-[200px] lg:flex-row lg:justify-start lg:gap-3 lg:rounded-full lg:px-3 lg:text-left",
                  on ? "border-2 border-hc-orange" : "border-2 border-white/[.07] lg:bg-hc-surface-2",
                )}
                data-testid={heart ? "club-heart" : "club-sympathy"}
              >
                <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-hc-surface-3">
                  {busy === n ? <Loader2 className="h-5 w-5 animate-spin" /> : <ClubLogo src={rows[n]?.escudo_url ?? undefined} alt={n} clubName={n} className="!h-[72%] !w-[72%] object-contain" />}
                </span>
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold lg:text-[17px]">{clubDisplayName(n)}</span>
                  <span className={cn("block text-[13px] lg:text-[15px]", heart ? "text-hc-orange-text" : "text-hc-muted")}>{heart ? t("inicio.heart") : t("inicio.sympathy")}</span>
                </span>
              </button>
            </li>
          );
        })}
        {showAdd && (
          <li>
            <button
              type="button"
              onClick={() => navigate("/simpatias")}
              className="hc-press flex h-[118px] w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-white/20 px-2 text-center text-hc-text-2 lg:h-[80px] lg:w-auto lg:flex-row lg:gap-3 lg:rounded-full lg:px-4 lg:pr-6"
              data-testid="club-add"
            >
              <span className="grid h-12 w-12 flex-none place-items-center rounded-full bg-hc-surface-2">
                <Plus className="h-5 w-5" aria-hidden />
              </span>
              <span>
                <span className="block text-[15px] font-semibold lg:hidden">{t("inicio.add_short")}</span>
                <span className="block text-[13px] text-hc-muted lg:hidden">{free === 1 ? t("inicio.slots_one") : t("inicio.slots_many", { count: free })}</span>
                <span className="hidden text-[17px] font-semibold text-hc-text lg:block">{t("inicio.add_sympathy")}</span>
              </span>
            </button>
          </li>
        )}
      </ul>
      {msg && (
        <p className="mt-2 text-sm text-hc-muted" role="status">
          {msg}
        </p>
      )}
    </section>
  );
}
