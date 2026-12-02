/**
 * [CAMINHO]: src/components/dashboard/CompleteProfileCard.tsx
 * [MÓDULO]: Cartão OPCIONAL "Complete seu perfil" no Painel (visual novo): a pergunta da profissão saiu da frente do Ranking e agora
 * mora aqui, depois do voto. Ajuda a liberar o Raio-X da torcida. "Agora não" esconde o cartão neste aparelho por 7 dias.
 * Só aparece quando a chavinha "form_socio" está ligada no Admin e o torcedor ainda não respondeu. Nada de dinheiro: só a profissão.
 */
import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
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
    <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4" data-testid="complete-profile-card">
      <h2 className="text-lg font-black uppercase">✨ {t("painel.profile_title")}</h2>
      <p className="mt-1 text-base text-white/65">{t("painel.profile_sub")}</p>
      <div className="mt-3 space-y-3">
        <ProfessionAutocomplete value={profissao} onChange={setProfissao} placeholder={t("entrar.rank_placeholder")} />
        <div className="flex gap-2">
          <button
            onClick={save}
            disabled={!canSave || saving}
            className="flex h-12 flex-1 items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white disabled:opacity-50"
            style={{ backgroundColor: accent }}
            data-testid="profile-save"
          >
            {saving && <Loader2 className="h-4 w-4 animate-spin" />} {t("painel.profile_save")}
          </button>
          <button onClick={dismiss} className="h-12 rounded-2xl border border-white/15 px-4 text-sm text-white/70" data-testid="profile-dismiss">
            {t("painel.profile_later")}
          </button>
        </div>
      </div>
    </section>
  );
}
