/**
 * [CAMINHO]: src/components/VoteGate.tsx
 * [MÓDULO]: Páginas do censo (ranking, mapa de calor) só para quem já votou (ordem do Beto, 11/12/2026).
 * Quem não votou — visitante sem login ou logado sem voto — vê um convite para votar no lugar da página.
 * O master sempre entra; o modo simulação (?sim=1) também. A página por trás nem é montada, então nada é consultado no banco.
 * Logado e "sem voto": confere de novo no banco antes do convite (a checagem do login desiste em 3 s; com o banco lento,
 * quem já votou não pode ver o convite por engano).
 */
import { useEffect, useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { Loader2 } from "lucide-react";
import logo from "@/assets/logo-384.png";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { isMasterEmail } from "@/lib/master";
import { anonymousTarget, notVotedTarget } from "@/lib/entry-flow";

export default function VoteGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { user, realUser, isAuthReady, isLoading, isAuthenticated, hasVoted, simActive } = useUser();
  const master = isMasterEmail((realUser ?? user)?.email);
  const uid = isAuthenticated && !hasVoted && !master && !simActive ? user?.id ?? null : null;
  const [recheck, setRecheck] = useState<{ uid: string; voted: boolean } | null>(null);

  useEffect(() => {
    if (!uid || recheck?.uid === uid) return;
    let alive = true;
    void (async () => {
      const { count, error } = await supabase.from("votos").select("id", { count: "exact", head: true }).eq("user_id", uid);
      if (alive) setRecheck({ uid, voted: !error && (count ?? 0) > 0 });
    })();
    return () => { alive = false; };
  }, [uid, recheck?.uid]);

  const rechecking = !!uid && recheck?.uid !== uid;
  if (!isAuthReady || (isAuthenticated && isLoading) || rechecking) {
    return (
      <div className="grid min-h-screen place-items-center bg-hc-bg" data-testid="vote-gate-loading">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
      </div>
    );
  }

  if (master || simActive || hasVoted || (uid && recheck?.voted)) return <>{children}</>;

  const go = () => navigate(isAuthenticated ? notVotedTarget() : anonymousTarget());

  return (
    <div className="min-h-screen bg-hc-bg px-5 pb-28 pt-10 text-hc-text lg:pt-20" data-testid="vote-gate">
      <section className="relative mx-auto max-w-[520px] overflow-hidden rounded-card-lg border border-hc-orange/30 bg-hc-surface px-6 py-9 text-center shadow-[0_20px_60px_rgba(255,107,0,0.18)]">
        <div className="pointer-events-none absolute -top-24 left-1/2 h-48 w-48 -translate-x-1/2 rounded-full bg-hc-orange/25 blur-3xl" />
        <img src={logo} alt="Heart Club" className="relative mx-auto h-36 w-36 object-contain mix-blend-screen" data-testid="vote-gate-logo" />
        <p className="relative mt-5 text-[13px] font-semibold uppercase tracking-[0.18em] text-hc-orange-text">{t("vote_gate.badge")}</p>
        <h1 className="relative mt-2 font-display text-[34px] font-extrabold uppercase leading-[1.05] lg:text-[42px]">{t("vote_gate.title")}</h1>
        <p className="relative mx-auto mt-4 max-w-[40ch] text-[17px] leading-relaxed text-hc-text-2">{t("vote_gate.body")}</p>
        <button
          type="button"
          onClick={go}
          className="relative mt-7 w-full rounded-full bg-hc-orange px-6 py-4 font-display text-[20px] font-extrabold uppercase text-white transition-transform hover:scale-[1.02] active:scale-[0.98]"
          data-testid="vote-gate-cta"
        >
          {t("vote_gate.button")}
        </button>
        <p className="relative mt-4 text-[14px] text-hc-muted">{t("vote_gate.foot")}</p>
      </section>
    </div>
  );
}
