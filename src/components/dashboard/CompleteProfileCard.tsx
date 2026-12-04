/**
 * [CAMINHO]: src/components/dashboard/CompleteProfileCard.tsx
 * [MÓDULO]: Cartão OPCIONAL "Complete seu perfil" no Painel (visual novo): a pergunta da profissão saiu da frente do Ranking e agora
 * mora aqui, depois do voto. Ajuda a liberar o Raio-X da torcida. "Agora não" esconde o cartão neste aparelho por 7 dias.
 * Só aparece quando a chavinha "form_socio" está ligada no Admin e o torcedor ainda não respondeu. Nada de dinheiro: só a profissão.
 */
import { useEffect, useState } from "react";
import { UserRound, Loader2 } from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/hooks/use-toast";
import { useFeatureFlag } from "@/lib/feature-flags";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import ProfessionAutocomplete from "@/components/ProfessionAutocomplete";

const DISMISS_KEY = "hc_perfil_card_dispensado";
const DISMISS_MS = 7 * 24 * 60 * 60 * 1000;

export default function CompleteProfileCard({ accent }: { accent: string }) {
  const { user, profile, isAuthenticated, refreshProfile } = useUser();
  const flag = useFeatureFlag("form_socio");
  const { toast } = useToast();
  const { t } = useTranslationApp();
  const [profissao, setProfissao] = useState("");
  const [saving, setSaving] = useState(false);
  const [hidden, setHidden] = useState(false);

  useEffect(() => {
    try {
      const at = Number(localStorage.getItem(DISMISS_KEY) || 0);
      if (at && Date.now() - at < DISMISS_MS) setHidden(true);
    } catch {
      /* sem armazenamento */
    }
  }, []);

  const p = profile as any;
  const falta = !p?.profissao || !String(p.profissao).trim();
  if (hidden || !flag.enabled || !isAuthenticated || !user || !profile || !falta) return null;

  const canSave = profissao.trim().length >= 2;
  const save = async () => {
    if (!canSave) return;
    setSaving(true);
    const { error } = await supabase.from("profiles").update({ profissao: profissao.trim() }).eq("id", user.id);
    if (error) {
      setSaving(false);
      toast({ variant: "destructive", title: t("entrar.rank_error") });
      return;
    }
    await refreshProfile().catch(() => {});
    setSaving(false);
    toast({ title: t("entrar.rank_thanks") });
  };
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {
      /* ok */
    }
    setHidden(true);
  };

  return (
    <section className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-7" data-testid="complete-profile-card">
      <div className="flex items-start gap-3.5">
        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
          <UserRound className="h-5 w-5" aria-hidden />
        </span>
        <div className="min-w-0">
          <h2 className="font-display text-[22px] font-bold uppercase leading-tight">{t("painel.profile_title")}</h2>
          <p className="mt-1 text-[15px] text-hc-muted">{t("painel.profile_sub")}</p>
        </div>
      </div>
      <div className="mt-4 space-y-3 lg:flex lg:items-start lg:gap-3 lg:space-y-0">
        <div className="min-w-0 lg:flex-1">
          <ProfessionAutocomplete value={profissao} onChange={setProfissao} placeholder={t("entrar.rank_placeholder")} />
        </div>
        <div className="flex gap-2">
          <button
            onClick={save}
            disabled={!canSave || saving}
            className="hc-press flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-hc-orange px-6 text-[16px] font-bold text-hc-bg disabled:opacity-40 lg:flex-none"
            data-testid="profile-save"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("painel.profile_save")}
          </button>
          <button onClick={dismiss} className="hc-press h-12 rounded-full px-5 text-[15px] font-semibold text-hc-text-2" data-testid="profile-dismiss">
            {t("painel.profile_later")}
          </button>
        </div>
      </div>
    </section>
  );
}
