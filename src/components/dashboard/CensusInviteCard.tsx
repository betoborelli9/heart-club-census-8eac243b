/**
 * [CAMINHO]: src/components/dashboard/CensusInviteCard.tsx
 * [MÓDULO]: Convite "Faltam N respostas no seu censo" no Início, para quem já votou e ainda deve respostas do censo.
 * Aparece até completar (some sozinho quando não falta nada), é pequeno e não bloqueia nada. Leva para /completar-perfil.
 */
import { ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { censusStatus } from "@/lib/profile-completion";

export function CensusBar({ percent, label }: { percent: number; label: string }) {
  return (
    <div className="h-2 w-full overflow-hidden rounded-full bg-hc-surface-4" role="progressbar" aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} aria-label={label}>
      <div className="h-full rounded-full bg-hc-orange transition-[width] duration-500" style={{ width: `${percent}%` }} />
    </div>
  );
}

export default function CensusInviteCard() {
  const navigate = useNavigate();
  const { t } = useTranslationApp();
  const { profile, hasVoted } = useUser();
  if (!profile || !hasVoted) return null;
  const { complete, percent, missing } = censusStatus(profile);
  if (complete) return null;
  const title = t("censo.invite_left", { count: missing.length });

  return (
    <button
      type="button"
      onClick={() => navigate("/completar-perfil")}
      className="hc-press block w-full rounded-card-lg border border-hc-orange/40 bg-hc-surface p-[18px] text-left lg:p-6"
      data-testid="census-invite"
    >
      <span className="flex items-center justify-between gap-3">
        <span className="font-display text-[22px] font-bold uppercase leading-tight">{title}</span>
        <span className="flex h-10 flex-none items-center gap-1 rounded-full bg-hc-orange pl-4 pr-3 text-[14px] font-bold text-hc-on-orange">
          {t("censo.invite_cta")} <ChevronRight className="h-4 w-4" aria-hidden />
        </span>
      </span>
      <span className="mb-3 mt-1 block text-[15px] text-hc-text-2">{t("censo.invite_sub")}</span>
      <CensusBar percent={percent} label={title} />
    </button>
  );
}
