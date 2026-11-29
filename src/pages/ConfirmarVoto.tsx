/**
 * [CAMINHO]: src/pages/ConfirmarVoto.tsx
 * [MÓDULO]: Último passo do fluxo novo. Assim que o torcedor chega aqui já logado, o VOTO É GRAVADO
 * na hora (src/lib/submit-vote.ts) — para o sistema ele já votou. A tela então pede o quadradinho dos
 * Termos e o "SIM, EU JURO!", que registra o aceite e leva o torcedor ao Dashboard.
 *
 * Modo simulação do Master (?sim=1): faz tudo igual, MAS NÃO GRAVA NADA — e depois mostra os
 * cartões "por que pedimos" que o torcedor vê no Dashboard, um de cada vez.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { Heart, Loader2, ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { useUser } from "@/contexts/UserContext";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { isMasterEmail } from "@/lib/master";
import { trackEntry } from "@/lib/entry-funnel";
import { NEW_ENTRY_FLOW_ENABLED, PENDING_VOTE_PARAM, adoptPendingVoteFromLink, clearPendingVote, loadPendingVote, markDeviceVoted, maskEmail } from "@/lib/entry-flow";
import { submitVote } from "@/lib/submit-vote";
import { supabase } from "@/integrations/supabase/client";
import { setSimClub, setSimSympathies } from "@/lib/sim-fan";
import { ClubLogo } from "@/components/ClubLogo";
import logo from "@/assets/logo.png";

const ConfirmarVoto = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { t } = useTranslationApp();
  const { toast } = useToast();
  const { user, realUser, profile, isAuthReady, isLoading, isAuthenticated, hasVoted, refreshProfile, updateProfile } = useUser();

  const isMaster = isMasterEmail((realUser ?? user)?.email);
  const sim = isMaster && params.get("sim") === "1";
  // A escolha fica no aparelho; se o link abriu em outro navegador (localStorage vazio), ela é refeita pelo link (?pv=…).
  const storedPending = useMemo(() => (sim ? loadPendingVote() : adoptPendingVoteFromLink(params.get(PENDING_VOTE_PARAM))), []); // eslint-disable-line react-hooks/exhaustive-deps
  const [discardedPending, setDiscardedPending] = useState(false);
  const pending = discardedPending ? null : storedPending;

  const needsTerms = !!profile && !(profile as any).terms_accepted_at;
  // Voltou depois (já tinha voto, sem escolha pendente) e ainda não aceitou os Termos: só aceita e entra.
  const termsOnly = !sim && !pending && hasVoted && needsTerms;
  // Fluxo direto: o torcedor viu o aviso "Ao continuar, você aceita os Termos…" ao tocar em entrar. Então o voto é
  // gravado na hora, o aceite é registrado junto e ele cai no painel — sem quadradinho nem "SIM, EU JURO!".
  // Escolha guardada sem esse sinal (ex.: link de fora, ou de antes desta mudança) segue pela tela de confirmação.
  const autoFlow = !termsOnly && !!pending?.terms;
  const [accepted, setAccepted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [recording, setRecording] = useState(false);
  const [recorded, setRecorded] = useState(false);
  const [recordError, setRecordError] = useState(false);
  const startedRef = useRef(false); // o voto só é gravado UMA vez por visita a esta tela

  // Já votou ANTES de chegar aqui e ainda sobrou uma escolha guardada: ela não vale mais (o voto nunca é regravado,
  // então o botão ficaria travado esperando "gravado"). Joga fora e trata como "só aceitar os Termos e entrar".
  useEffect(() => {
    if (sim || !isAuthReady || isLoading || startedRef.current) return;
    if (storedPending && !discardedPending && hasVoted) {
      clearPendingVote();
      setDiscardedPending(true);
    }
  }, [sim, isAuthReady, isLoading, hasVoted, storedPending, discardedPending]);

  // ── Porteiro
  useEffect(() => {
    if (!isAuthReady || isLoading) return;
    if (isMaster && !sim) {
      navigate("/entrar?sim=1", { replace: true });
      return;
    }
    if (!NEW_ENTRY_FLOW_ENABLED && !sim) {
      navigate("/", { replace: true });
      return;
    }
    if (!sim && !isAuthenticated) {
      navigate("/entrar", { replace: true });
      return;
    }
    // Já tinha votado antes de chegar aqui → Dashboard. (Se o voto foi gravado NESTA tela, fica: falta o aceite.)
    if (!sim && hasVoted && !startedRef.current && !needsTerms) {
      navigate("/dashboard", { replace: true });
      return;
    }
    if (!pending && !termsOnly) navigate(sim ? "/entrar?sim=1" : "/entrar", { replace: true });
  }, [isAuthReady, isLoading, isMaster, sim, isAuthenticated, hasVoted, pending, needsTerms, termsOnly, navigate]);

  // Depois do voto gravado: tela das simpatias (/simpatias), que leva ao painel quando o torcedor quiser.
  const goSympathies = (c?: { name: string; logo?: string | null } | null) => {
    const heart = c ?? storedPending?.club ?? null;
    navigate("/simpatias", { replace: true, state: heart ? { club: { name: heart.name, logo: heart.logo ?? null } } : null });
  };

  // Fluxo direto, logo depois do voto gravado: registra o aceite dos Termos (e as novidades, se marcou) e entra no painel.
  const finishAuto = async (wantsNews: boolean) => {
    setSubmitting(true);
    try {
      const { error } = await supabase.rpc("accept_terms" as any, { p_version: "1.0" });
      if (error) console.warn("[LGPD] accept_terms falhou (não-crítico):", error);
    } catch (err) {
      console.warn("[LGPD] accept_terms falhou (não-crítico):", err);
    }
    if (wantsNews) {
      try {
        const { error } = await supabase.rpc("set_email_news_opt_in" as any, { p_opt_in: true });
        if (error) console.warn("[LGPD] novidades por e-mail não gravadas (não-crítico):", error);
      } catch (err) {
        console.warn("[LGPD] novidades por e-mail não gravadas (não-crítico):", err);
      }
    }
    await refreshProfile().catch(() => {}); // o app precisa saber que os Termos foram aceitos
    toast({ title: t("entrar.vote_ok") });
    goSympathies();
    setSubmitting(false);
  };

  // Teste do Master no fluxo direto: o "torcedor novo" cai no Dashboard, sem gravar nada.
  useEffect(() => {
    if (!sim || !autoFlow || !pending || !isAuthReady || isLoading) return;
    setSimClub(pending.club.name);
    setSimSympathies(pending.sympathies.map((x) => x.name));
    clearPendingVote();
    goSympathies(pending.club);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, autoFlow, isAuthReady, isLoading]);

  // ── Grava o voto assim que o torcedor chega logado (fluxo real; o teste do Master nunca grava)
  const record = async () => {
    if (!user || !pending) return;
    const direct = autoFlow;
    const wantsNews = !!pending.news;
    startedRef.current = true;
    setRecording(true);
    setRecordError(false);
    try {
      await submitVote({
        user,
        profile,
        heartClub: pending.club,
        sympathyClubs: pending.sympathies,
        updateProfile,
        refreshProfile,
      });
      setRecorded(true);
      clearPendingVote();
      trackEntry("voto_gravado"); // fecha o funil da entrada (anônimo)
      // este aparelho já teve um voto: se voltar sem login, vê "Bem-vindo de volta, torcedor do <Clube>!"
      markDeviceVoted({ clubName: pending.club.name, logo: pending.club.logo, email: maskEmail(user.email) });
      if (direct) await finishAuto(wantsNews);
    } catch (err: any) {
      if (err?.code === "23505") {
        markDeviceVoted({ clubName: pending.club.name, logo: pending.club.logo, email: maskEmail(user.email) });
        // já existe voto original deste torcedor → conta como registrado
        setRecorded(true);
        clearPendingVote();
        if (direct) await finishAuto(wantsNews);
      } else {
        console.error("[CONFIRMAR_VOTO] erro ao gravar:", err);
        setRecordError(true);
        toast({ variant: "destructive", title: t("entrar.vote_error") });
      }
    } finally {
      setRecording(false);
    }
  };

  useEffect(() => {
    if (sim || !NEW_ENTRY_FLOW_ENABLED || startedRef.current) return;
    if (!isAuthReady || isLoading || !isAuthenticated || !user || isMaster || hasVoted || !pending) return;
    void record();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sim, isAuthReady, isLoading, isAuthenticated, user, isMaster, hasVoted, pending]);

  if (!isAuthReady || isLoading || (!pending && !termsOnly)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const club = pending?.club;
  const pendingSympathies = pending?.sympathies ?? [];

  const confirm = async () => {
    if (!sim && recordError && !recorded) {
      // a gravação falhou antes: "Tentar de novo" não exige o quadradinho
      await record();
      return;
    }
    if (!accepted) {
      toast({ variant: "destructive", title: t("entrar.terms_required") });
      return;
    }
    if (sim) {
      // Teste do Master: o torcedor novo "votou" — cai no Dashboard normal, sem gravar nada.
      if (!club) return;
      setSimClub(club.name);
      setSimSympathies(pendingSympathies.map((x) => x.name));
      clearPendingVote();
      goSympathies(club);
      return;
    }
    if (!user) return;
    if (recordError && !recorded) {
      // a gravação falhou antes: tenta de novo
      await record();
      return;
    }
    if (!recorded && !termsOnly) return; // ainda gravando
    setSubmitting(true);
    try {
      // Aceite dos Termos (LGPD) — o torcedor marcou o quadradinho
      await supabase.rpc("accept_terms" as any, { p_version: "1.0" });
    } catch (err) {
      console.warn("[LGPD] accept_terms falhou (não-crítico):", err);
    }
    await refreshProfile().catch(() => {}); // o app precisa saber que os Termos foram aceitos
    if (!termsOnly) toast({ title: t("entrar.vote_ok") });
    if (termsOnly) navigate("/dashboard", { replace: true });
    else goSympathies();
    setSubmitting(false);
  };

  // Fluxo direto: só mostra o clube e "Registrando seu voto…" enquanto grava (com "Tentar de novo" se a rede falhar).
  if (autoFlow && club) {
    return (
      <div className="min-h-screen bg-background text-white" data-testid="confirmar-auto">
        <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-4 px-4 py-10">
          <img src={logo} alt="Heart Club" className="h-14 w-14 object-contain" />
          <div className="flex w-full items-center gap-3 rounded-2xl border-2 border-primary bg-card p-3">
            <ClubLogo src={club.logo} alt={club.name} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-black uppercase italic tracking-tighter">{club.name}</p>
              <p className="text-[10px] font-bold uppercase text-white/50">{club.location}</p>
            </div>
            <Heart className="h-6 w-6 fill-current text-primary" />
          </div>
          {!sim && recordError ? (
            <>
              <p className="w-full text-center text-sm font-bold text-red-400">{t("entrar.vote_error")}</p>
              <Button
                onClick={record}
                className="btn-orange-gradient h-12 w-full rounded-2xl text-lg font-black italic shadow-xl shadow-primary/20 active:scale-95"
              >
                {t("entrar.retry")}
              </Button>
              <button
                onClick={() => {
                  clearPendingVote();
                  navigate("/entrar");
                }}
                className="text-xs font-bold uppercase text-white/40 hover:text-white/70"
              >
                {t("entrar.back")}
              </button>
            </>
          ) : (
            <p className="flex items-center gap-2 text-sm font-bold text-white/80">
              <Loader2 className="h-5 w-5 animate-spin text-primary" /> {t("entrar.vote_recording")}
            </p>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background text-white">
      <div className="mx-auto flex w-full max-w-sm flex-col items-center gap-3 px-4 py-4 sm:gap-4 sm:py-6">
        <img src={logo} alt="Heart Club" className="h-12 w-12 object-contain sm:h-14 sm:w-14" />

        <div className="space-y-2 text-center">
          <h1 className="text-2xl font-black italic uppercase tracking-tighter sm:text-[26px]">
            {termsOnly ? t("entrar.terms_only_title") : t("entrar.confirm_title")}
          </h1>
          <p className="text-sm text-white/70">
            {termsOnly ? t("entrar.terms_only_sub") : t("entrar.confirm_sub", { club: club?.name })}
          </p>
        </div>

        {club && (
          <div className="flex w-full items-center gap-3 rounded-2xl border-2 border-primary bg-card p-3">
            <ClubLogo src={club.logo} alt={club.name} size="lg" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-lg font-black uppercase italic tracking-tighter">{club.name}</p>
              <p className="text-[10px] font-bold uppercase text-white/50">{club.location}</p>
            </div>
            <Heart className="h-6 w-6 fill-current text-primary" />
          </div>
        )}

        {!sim && recordError && (
          <p className="w-full text-center text-sm font-bold text-red-400">{t("entrar.vote_error")}</p>
        )}

        {pendingSympathies.length > 0 && (
          <div className="w-full space-y-2">
            <p className="text-xs font-black uppercase italic text-white/50">{t("entrar.sympathies_label")}</p>
            <div className="flex flex-wrap gap-2">
              {pendingSympathies.map((s) => (
                <span key={s.name} className="flex items-center gap-2 rounded-full border border-white/10 bg-card px-3 py-1.5 text-xs font-bold uppercase">
                  <ClubLogo src={s.logo} alt={s.name} size="xs" /> {s.name}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* QUADRADINHO DOS TERMOS — no momento certo: depois do login, antes de gravar o voto */}
        <label
          htmlFor="accept-terms-vote"
          className="flex w-full cursor-pointer items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-3"
        >
          <Checkbox
            id="accept-terms-vote"
            checked={accepted}
            onCheckedChange={(v) => setAccepted(v === true)}
            className="mt-0.5"
          />
          <span className="text-sm leading-snug text-white/80">
            {t("entrar.terms_pre")}
            <Link to="/termos" target="_blank" className="text-primary underline" onClick={(e) => e.stopPropagation()}>
              {t("entrar.terms_link")}
            </Link>
            {t("entrar.terms_and")}
            <Link to="/privacidade" target="_blank" className="text-primary underline" onClick={(e) => e.stopPropagation()}>
              {t("entrar.privacy_link")}
            </Link>
            .
          </span>
        </label>

        <p className="flex items-start gap-2 text-xs text-white/50">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
          {t("entrar.privacy_line")}
        </p>

        <Button
          onClick={confirm}
          disabled={sim ? !accepted : recordError ? false : !accepted || !(recorded || termsOnly) || submitting}
          className="btn-orange-gradient h-12 w-full rounded-2xl text-lg font-black italic shadow-xl shadow-primary/20 active:scale-95 disabled:opacity-40"
        >
          {submitting || (!sim && recording) ? (
            <Loader2 className="h-6 w-6 animate-spin" />
          ) : recordError ? (
            t("entrar.retry")
          ) : (
            t(termsOnly ? "entrar.enter_cta" : "entrar.yes_swear")
          )}
        </Button>
        <button
          onClick={() => {
            // "Voltar" = trocar de clube: sem limpar a escolha guardada, a tela de entrada mandaria o torcedor de volta para cá
            if (!sim) clearPendingVote();
            navigate(sim ? "/entrar?sim=1" : "/entrar");
          }}
          disabled={submitting}
          hidden={!sim && (recording || recorded || termsOnly)}
          className="text-xs font-bold uppercase text-white/40 hover:text-white/70"
        >
          {t("entrar.back")}
        </button>
      </div>
    </div>
  );
};

export default ConfirmarVoto;
