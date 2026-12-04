/**
 * NotificationSettings — /notificacoes
 * Preferências de alerta + botão para assinar push no navegador. Isolado.
 * Visual novo (03/12/2026, receita "tela nova"): mesmo funcionamento — cria as preferências padrão na 1ª visita e cada chave grava na hora.
 */
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useTranslation } from "react-i18next";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { Switch } from "@/components/ui/switch";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, BellRing, Flag, Goal, PlayCircle, Users } from "lucide-react";
import { ensurePushSubscription, isPushSupported } from "@/lib/push";

type Prefs = {
  alert_kickoff: boolean;
  alert_lineup: boolean;
  alert_goal: boolean;
  alert_fulltime: boolean;
};

const DEFAULTS: Prefs = { alert_kickoff: true, alert_lineup: true, alert_goal: true, alert_fulltime: true };
const KEYS: (keyof Prefs)[] = ["alert_kickoff", "alert_lineup", "alert_goal", "alert_fulltime"];
const ICONS: Record<keyof Prefs, typeof Flag> = { alert_kickoff: PlayCircle, alert_lineup: Users, alert_goal: Goal, alert_fulltime: Flag };

export default function NotificationSettings() {
  const { t } = useTranslation();
  const { user } = useUser();
  const navigate = useNavigate();
  const [prefs, setPrefs] = useState<Prefs>(DEFAULTS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user?.id) { setLoading(false); return; }
    (async () => {
      const { data } = await supabase
        .from("notification_preferences")
        .select("alert_kickoff, alert_lineup, alert_goal, alert_fulltime")
        .eq("user_id", user.id).maybeSingle();
      if (data) {
        setPrefs(data as Prefs);
      } else {
        // Opt-out automático: cria registro com todos os alertas ativos por padrão
        await supabase.from("notification_preferences").upsert(
          { user_id: user.id, ...DEFAULTS },
          { onConflict: "user_id" },
        );
        setPrefs(DEFAULTS);
      }
      setLoading(false);
    })();
  }, [user?.id]);

  async function update(key: keyof Prefs, value: boolean) {
    if (!user?.id) return;
    const next = { ...prefs, [key]: value };
    setPrefs(next);
    await supabase.from("notification_preferences").upsert({ user_id: user.id, ...next }, { onConflict: "user_id" });
  }

  async function enablePush() {
    const res = await ensurePushSubscription();
    if (res.ok) toast.success(t("notifications.push_enabled"));
    else toast.error(t(`notifications.push_error.${res.reason}`, { defaultValue: t("notifications.push_error_generic") }));
  }

  const pushOk = isPushSupported();

  return (
    <div className="min-h-screen bg-hc-bg text-hc-text" data-testid="notif-page">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/dashboard"))}
            className="hc-press mt-0.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 lg:mt-3 lg:h-12 lg:w-12"
            aria-label={t("noticias.back")}
          >
            <ArrowLeft className="h-5 w-5" aria-hidden />
          </button>
          <div className="min-w-0">
            <h1 className="font-display text-[40px] font-extrabold uppercase leading-none lg:text-[64px]">{t("notifications.title")}</h1>
            <p className="mt-1.5 text-[15px] text-hc-muted lg:text-[17px]">{t("notifications.page_subtitle")}</p>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-5 lg:mt-10 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] lg:items-start lg:gap-7">
          {/* Alertas do jogo: cada chave grava na hora (igual antes) */}
          <section className="hc-reveal rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-8" data-testid="notif-alerts">
            <h2 className="font-display text-[22px] font-bold uppercase lg:text-[24px]">{t("notifications.alerts_title")}</h2>
            {loading ? (
              <div className="mt-4 space-y-3" aria-busy="true">
                {KEYS.map((k) => (
                  <div key={k} className="hc-skeleton h-14 rounded-row" />
                ))}
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-white/[.07]">
                {KEYS.map((k) => {
                  const Icon = ICONS[k];
                  return (
                    <li key={k}>
                      <label htmlFor={`n-${k}`} className="flex min-h-[72px] cursor-pointer items-center gap-3.5 py-3">
                        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
                          <Icon className="h-5 w-5" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[16px] font-semibold">{t(`notifications.${k}.label`)}</span>
                          <span className="mt-0.5 block text-[14px] text-hc-muted">{t(`notifications.${k}.desc`)}</span>
                        </span>
                        <Switch id={`n-${k}`} checked={prefs[k]} onCheckedChange={(v) => update(k, v)} tone="hc" className="flex-none" data-testid={`switch-${k}`} />
                      </label>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Avisos com o site fechado (push do navegador) */}
          <section className="hc-reveal rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px] lg:p-8" data-testid="notif-push">
            <span className="grid h-12 w-12 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
              <BellRing className="h-5 w-5" aria-hidden />
            </span>
            <h2 className="mt-4 font-display text-[22px] font-bold uppercase lg:text-[24px]">{t("notifications.browser_push_title")}</h2>
            <p className="mt-1.5 text-[15px] text-hc-muted">{t("notifications.browser_push_desc")}</p>
            <button
              type="button"
              onClick={enablePush}
              disabled={!pushOk}
              className="hc-press mt-5 flex h-14 w-full items-center justify-center rounded-full bg-hc-orange text-[17px] font-bold text-hc-bg disabled:opacity-40"
              data-testid="notif-enable-push"
            >
              {t("notifications.enable_browser_push")}
            </button>
            {!pushOk && <p className="mt-3 text-[13px] text-hc-muted">{t("notifications.push_unsupported")}</p>}
          </section>
        </div>
      </main>
    </div>
  );
}
