/**
 * [CAMINHO]: src/pages/Entrar.tsx
 * [MÓDULO]: Porta de entrada do torcedor — SÓ DUAS AÇÕES:
 *  1) Escolher o time: digita o clube do coração e toca nele.
 *  2) Entrar: com o clube no topo aparecem "Continuar com Google" e o link por e-mail, com o aviso dos Termos.
 * O voto é gravado em /confirmar-voto assim que o torcedor volta do login (Google) ou abre o link do e-mail,
 * e o aceite dos Termos é registrado junto. Sem "Juro lealdade", sem "Confirme seu voto", sem simpatias
 * (as simpatias são opcionais e ficam no painel).
 *
 * Dentro do Instagram/Facebook o Google é bloqueado: o botão é o MESMO "Continuar com Google".
 *  - Android: abre esta página no Chrome (levando o clube) e o login com Google começa SOZINHO ao chegar lá (?go=google).
 *  - iPhone: avisa para abrir no navegador; o link por e-mail funciona normalmente.
 *
 * Aparelho que já teve um voto e voltou sem login vê "Bem-vindo de volta!" no lugar da busca.
 * Segurança: enquanto NEW_ENTRY_FLOW_ENABLED for false, esta rota só abre para o Master em modo teste (?sim=1).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams, Link } from "react-router-dom";
import { Check, CheckCircle2, ChevronLeft, Loader2, Lock, Mail, Search, Users } from "lucide-react";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { isMasterEmail } from "@/lib/master";
import {
  AUTO_GOOGLE_PARAM,
  NEW_ENTRY_FLOW_ENABLED,
  PENDING_VOTE_PARAM,
  clearVotedDevice,
  decodePendingVoteParam,
  encodePendingVoteParam,
  loadPendingVote,
  readVotedDevice,
  savePendingVote,
} from "@/lib/entry-flow";
import { buildChromeIntentUrl, detectInAppBrowser } from "@/lib/in-app-browser";
import { GoogleIcon } from "@/components/GoogleIcon";
import { useStuckButtonRelease } from "@/hooks/useStuckButtonRelease";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { isSimActive, startSim } from "@/lib/sim-fan";
import type { ClubSearchResult } from "@/lib/search-clubs";
import { ClubLogo } from "@/components/ClubLogo";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { PopularClubs } from "@/components/entrar/PopularClubs";
import { entryVisitorId, trackEntry } from "@/lib/entry-funnel";
import { teamPalette } from "@/lib/team-palette";
import { TeamStripes } from "@/components/TeamHeroBanner";
import { crestPlateBg } from "@/lib/team-palette";
import { clubDisplayName } from "@/lib/display-names";
import { StepIndicator } from "@/components/hc/StepIndicator";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import logo from "@/assets/logo-384.png"; // cópia leve (67 KB) do logo de 1000 px: a abertura carrega rápido no celular

type Stage = "intro" | "pick" | "login";
const INTRO_MS = 1500; // logo parado: no máximo 2 s
const AUTO_GOOGLE_GUARD_KEY = "hc_auto_google_at";
const AUTO_GOOGLE_GUARD_MS = 60_000; // evita laço se o torcedor voltar do Google com o "voltar" do navegador
const ORIGIN_PARAM = "vi"; // id anônimo do visitante no Instagram, levado no link que abre o Chrome (liga os dois no contador de passos)

const Entrar = () => {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const { t, language } = useTranslationApp();
  const { toast } = useToast();
  const { user, realUser, isAuthReady, isLoading, isAuthenticated, hasVoted } = useUser();

  // Durante o teste do Master, user é o torcedor novo de mentira; o Master de verdade é realUser.
  const isMaster = isMasterEmail((realUser ?? user)?.email);
  const sim = isMaster && params.get("sim") === "1";

  // Navegador interno (Instagram, Facebook, TikTok…): o Google bloqueia o login ali.
  const inApp = useMemo(() => detectInAppBrowser(), []);
  // Link com a escolha do time (vindo do Instagram pelo Chrome): o torcedor já escolheu, vai direto às opções de entrar.
  const linkVote = useMemo(() => (params.get("sim") === "1" ? null : decodePendingVoteParam(params.get(PENDING_VOTE_PARAM))), []); // eslint-disable-line react-hooks/exhaustive-deps
  // Veio do Instagram para o Chrome pedindo para o login com Google começar sozinho.
  const wantsAutoGoogle = useMemo(() => params.get("sim") !== "1" && params.get(AUTO_GOOGLE_PARAM) === "google", []); // eslint-disable-line react-hooks/exhaustive-deps

  const originId = useMemo(() => params.get(ORIGIN_PARAM), []); // eslint-disable-line react-hooks/exhaustive-deps

  const [stage, setStage] = useState<Stage>(() => {
    if (linkVote) return "login";
    try {
      return sessionStorage.getItem("hc_intro_seen") === "1" && params.get("sim") !== "1" ? "pick" : "intro";
    } catch {
      return "intro";
    }
  });
  const [heartClub, setHeartClub] = useState<ClubSearchResult | null>(linkVote?.club ?? null);
  // Este aparelho já teve um torcedor que votou (marca com clube + e-mail mascarado): quem volta sem login vê
  // "Bem-vindo de volta, torcedor do <Clube>!" no lugar da busca.
  const [votedInfo, setVotedInfo] = useState(() => (!linkVote && params.get("sim") !== "1" ? readVotedDevice() : null));
  const showWelcomeBack = !!votedInfo && !isAuthenticated && !sim;
  // "Já votei — Entrar": mostra direto o Google e o link por e-mail, sem pedir clube (quem votou em outro aparelho).
  // (o botão "Já votei — Entrar" saiu da tela por decisão do visual novo: quem votou entra direto no painel; esta tela segue
  // disponível pelo endereço /entrar?ja-votei=1)
  const [signinMode, setSigninMode] = useState(() => params.get("ja-votei") === "1");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState<"google" | "magic" | null>(null);
  const [iosHint, setIosHint] = useState(false);
  const [popularIds, setPopularIds] = useState<string[]>([]); // clubes da grade "Mais votados"
  const [linkSentTo, setLinkSentTo] = useState<string | null>(null); // card "Link enviado para …" (tela 02)
  // Simpatias não são mais pedidas aqui (ficam para o painel); só preserva as que vierem num link antigo.
  const sympathies = useMemo<ClubSearchResult[]>(() => linkVote?.sympathies ?? [], [linkVote]);
  const heartSearch = useClubSearch();
  // Cores do clube escolhido vindas do cadastro (clubes_cache/club_colors/enriquecimento): o cartão "Seu voto"
  // não pode ficar laranja só porque o resultado da busca (API) veio sem cor — regra do dono p/ qualquer clube.
  const fetchedTeam = useTeamPalette(heartClub?.name);
  const simStarted = useRef(false);
  const autoGoogleStarted = useRef(false);

  // Nada nesta tela pode alargar a página no celular (o Chrome do Android "estica" a tela e corta o lado direito):
  // enquanto a porta de entrada está aberta, o que passar da borda é cortado em vez de empurrar o resto.
  useEffect(() => {
    const root = document.documentElement;
    const before = root.style.overflowX;
    root.style.overflowX = "clip";
    return () => {
      root.style.overflowX = before;
    };
  }, []);

  // Código de quem indicou (?ref=): guarda no aparelho para creditar o Embaixador depois do login. Vai na URL porque o
  // salto Instagram → Chrome abre outro navegador, que não enxerga o armazenamento do primeiro.
  useEffect(() => {
    const ref = params.get("ref");
    if (!ref || sim) return;
    try {
      localStorage.setItem("hc_ref_code", ref);
      if (!localStorage.getItem("hc_ref_at")) localStorage.setItem("hc_ref_at", new Date().toISOString());
    } catch {
      /* ignora */
    }
  }, [params, sim]);

  // Contador de passos: abriu a tela (e, se veio do Instagram pelo Chrome, "chegou no Chrome"). Não conta o teste do Master.
  const openedTracked = useRef(false);
  useEffect(() => {
    if (openedTracked.current || sim || !isAuthReady) return;
    openedTracked.current = true;
    trackEntry("abriu", originId);
    if (wantsAutoGoogle && !inApp.inApp) trackEntry("chrome_chegou", originId);
  }, [sim, isAuthReady, originId, wantsAutoGoogle, inApp.inApp]);

  // Teste do Master: começa do zero como um torcedor novo (nada do perfil/voto real aparece).
  useEffect(() => {
    if (!sim || simStarted.current) return;
    simStarted.current = true;
    if (!isSimActive() || stage === "intro") startSim();
  }, [sim, stage]);

  // Escolha vinda no link: guarda no aparelho (o login com Google volta para "/" e precisa achá-la).
  // Guardada SEM o sinal de "Termos mostrados": link de fora nunca grava voto sozinho; o aceite só vale no clique de entrar.
  const linkVoteSaved = useRef(false);
  useEffect(() => {
    if (!linkVote || linkVoteSaved.current) return;
    linkVoteSaved.current = true;
    savePendingVote(linkVote.club, linkVote.sympathies);
  }, [linkVote]);
  // Já logado, ainda sem voto, e já escolheu o clube (link ?pv= ou guardado no aparelho): segue para o voto.
  useEffect(() => {
    if (!isAuthReady || isLoading || sim) return;
    if (!isAuthenticated || hasVoted || isMasterEmail((realUser ?? user)?.email)) return;
    if (linkVote || loadPendingVote()) navigate("/confirmar-voto", { replace: true });
  }, [linkVote, isAuthReady, isLoading, sim, isAuthenticated, hasVoted, realUser, user, navigate]);

  // ── Porteiro: rota nova só abre para o Master em teste (enquanto o fluxo novo não estiver ligado).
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
    if (isAuthenticated && hasVoted && !isMaster) navigate("/dashboard", { replace: true });
  }, [isAuthReady, isLoading, isMaster, sim, isAuthenticated, hasVoted, navigate]);

  // ── Logo parado: some sozinho em 1,5 s (ou ao tocar na tela).
  const finishIntro = useCallback(() => {
    try {
      sessionStorage.setItem("hc_intro_seen", "1");
    } catch {
      /* ignora */
    }
    setStage((s) => (s === "intro" ? "pick" : s));
  }, []);
  useEffect(() => {
    if (stage !== "intro") return;
    const timer = setTimeout(finishIntro, INTRO_MS);
    return () => clearTimeout(timer);
  }, [stage, finishIntro]);

  // Sem segundo botão (regra restaurada do site antigo): tocar no time já abre, na mesma tela (/entrar),
  // as opções de entrar — Google ou link por e-mail. O torcedor novo não pode precisar adivinhar um
  // botão "Votar no <Time>" depois de tocar no clube.
  const pickHeart = (club: ClubSearchResult) => {
    heartSearch.reset();
    // Já logado e sem voto (caso raro): sem o aviso dos Termos na tela, vai pela confirmação normal.
    if (!sim && isAuthenticated) {
      savePendingVote(club, []);
      navigate("/confirmar-voto", { replace: true });
      return;
    }
    if (!sim) trackEntry("toque_time", originId);
    setHeartClub(club);
    setStage("login");
    window.scrollTo?.({ top: 0 });
  };

  const changeClub = () => {
    setHeartClub(null);
    setLinkSentTo(null);
    setIosHint(false);
    heartSearch.reset();
    setStage("pick");
  };

  // Quem toca em "Continuar" já viu o aviso "Ao continuar, você aceita os Termos…" logo abaixo dos botões.
  const flags = { terms: true };

  // Login com Google no navegador de verdade. Com clube escolhido, guarda a escolha ANTES de sair para o Google:
  // ao voltar, o voto é gravado na hora. No teste do Master só avança a tela (sem login de verdade).
  const startGoogle = useCallback(async () => {
    const choosing = stage === "login" && heartClub;
    if (choosing) savePendingVote(heartClub, sympathies, flags);
    if (sim) {
      if (choosing) navigate("/confirmar-voto?sim=1");
      return;
    }
    // sem internet o Google não abre: avisa na hora, em vez de deixar o botão girando
    if (navigator.onLine === false) {
      toast({ variant: "destructive", title: t("entrar.slow_network") });
      return;
    }
    setBusy("google");
    trackEntry("google_iniciado", originId);
    // Login pelo Supabase (caminho antigo, que sempre funcionou). O caminho direto pelo Google
    // (/auth/google) ficou desligado: depende de redirect/client-id configurados no Google Cloud e
    // travava o voto se estivessem errados — funcional tem que estar impecável primeiro.
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${window.location.origin}/` },
    });
    if (error) {
      toast({ variant: "destructive", title: t("entrar.login_error") });
      setBusy(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, heartClub, sympathies, sim, navigate, toast, t, language]);

  // O botão nunca fica preso girando: ao voltar da tela do Google ou com internet fraca, ele volta a funcionar.
  useStuckButtonRelease(busy === "google", (reason) => {
    setBusy((b) => (b === "google" ? null : b));
    if (reason === "slow") toast({ title: t("entrar.slow_network") });
  });

  // Android dentro do Instagram/Facebook: abre ESTA página no Chrome (levando o clube escolhido) e o Google começa sozinho lá.
  const openInChromeForGoogle = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("sim");
      const pv = stage === "login" && heartClub ? encodePendingVoteParam(heartClub, sympathies) : null;
      if (pv) url.searchParams.set(PENDING_VOTE_PARAM, pv);
      else url.searchParams.delete(PENDING_VOTE_PARAM);
      url.searchParams.set(AUTO_GOOGLE_PARAM, "google");
      const vi = entryVisitorId();
      if (vi) url.searchParams.set(ORIGIN_PARAM, vi); // o Chrome avisa "cheguei" com este id: dá para ver se o salto Instagram → Chrome funciona
      trackEntry("abrir_chrome", originId);
      setBusy("google");
      window.location.href = buildChromeIntentUrl(url.toString());
      // se o Chrome não abrir, o botão volta ao normal (nada fica travado)
      setTimeout(() => setBusy((b) => (b === "google" ? null : b)), 4000);
    } catch (err) {
      console.error("[ENTRAR] não abriu no Chrome", err);
      setBusy(null);
    }
  };

  // O MESMO botão "Continuar com Google" em qualquer navegador; o que ele faz depende de onde a página está aberta.
  const onGoogleClick = () => {
    if (!sim) trackEntry("toque_google", originId);
    if (inApp.inApp && inApp.platform === "android") return openInChromeForGoogle();
    if (inApp.inApp && inApp.platform === "ios") {
      // iPhone: o torcedor abre a página no Safari pelo menu "•••". O endereço da página já leva o time escolhido e o pedido
      // para o Google começar sozinho, então ele não precisa escolher o time de novo.
      carryChoiceInUrl();
      if (!sim) trackEntry("aviso_ios", originId);
      return setIosHint(true);
    }
    void startGoogle();
  };

  // Põe no endereço da página (sem recarregar) o time escolhido + "começar o Google sozinho" + o id do visitante.
  const carryChoiceInUrl = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete("sim");
      const pv = stage === "login" && heartClub ? encodePendingVoteParam(heartClub, sympathies) : null;
      if (pv) url.searchParams.set(PENDING_VOTE_PARAM, pv);
      url.searchParams.set(AUTO_GOOGLE_PARAM, "google");
      const vi = entryVisitorId();
      if (vi) url.searchParams.set(ORIGIN_PARAM, vi);
      window.history.replaceState(window.history.state, "", url.pathname + url.search + url.hash);
    } catch {
      /* sem isso o torcedor só escolhe o time de novo no navegador */
    }
  };

  // Chegou no Chrome vindo do Instagram com ?go=google: o login com Google começa sozinho, sem outro toque.
  useEffect(() => {
    if (!wantsAutoGoogle || autoGoogleStarted.current || inApp.inApp || sim) return;
    if (!isAuthReady || isLoading || isAuthenticated) return;
    autoGoogleStarted.current = true;
    // tira o ?go=google do endereço: se o torcedor voltar do Google com "voltar", não começa de novo sozinho
    try {
      const clean = new URL(window.location.href);
      clean.searchParams.delete(AUTO_GOOGLE_PARAM);
      window.history.replaceState(window.history.state, "", clean.pathname + clean.search + clean.hash);
    } catch {
      /* ignora */
    }
    try {
      const last = Number(sessionStorage.getItem(AUTO_GOOGLE_GUARD_KEY) || 0);
      if (last && Date.now() - last < AUTO_GOOGLE_GUARD_MS) return;
      sessionStorage.setItem(AUTO_GOOGLE_GUARD_KEY, String(Date.now()));
    } catch {
      /* sem armazenamento: segue */
    }
    void startGoogle();
  }, [wantsAutoGoogle, inApp.inApp, sim, isAuthReady, isLoading, isAuthenticated, startGoogle]);

  // E-mail digitado: ao sair do campo fica guardado com o time escolhido, mesmo que a pessoa desista. Entra no lembrete único que já
  // existe (1 e-mail 24 h depois, só para quem ainda não votou). O e-mail master do dono nunca é gravado (nem aqui, nem no banco).
  const capturedEmail = useRef("");
  const captureTypedEmail = () => {
    try {
      const typed = email.trim().toLowerCase();
      if (sim || !heartClub || typed.length > 254 || !/^[^@\s]+@[^@\s]+\.[^@\s]{2,}$/.test(typed) || isMasterEmail(typed)) return;
      const key = typed + "|" + heartClub.name;
      if (capturedEmail.current === key) return;
      capturedEmail.current = key;
      void Promise.resolve(
        (supabase as any).rpc("registrar_email_interessado", { p_email: typed, p_club: heartClub.name, p_pv: encodePendingVoteParam(heartClub, []) }),
      )
        .then(() => undefined)
        .catch(() => undefined);
    } catch {
      /* nunca atrapalha a tela */
    }
  };

  const loginMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !heartClub) return;
    savePendingVote(heartClub, sympathies, flags);
    if (sim) {
      navigate("/confirmar-voto?sim=1");
      return;
    }
    setBusy("magic");
    trackEntry("envio_link_email", originId);
    try {
      const { data, error } = await supabase.functions.invoke("heart-club-auth", {
        body: {
          email: email.trim(),
          redirectOrigin: window.location.origin,
          // a escolha do time vai junto no link do e-mail (ele pode abrir em outro navegador) e fica guardada como voto pendente
          pendingVote: encodePendingVoteParam(heartClub, sympathies, flags),
        },
      });
      if (error || (data && (data as any).error)) {
        // 429 do limite de links (magic_link_rate_limited) vem no corpo do erro;
        // preserva o código para o aviso específico lá no catch.
        let code = (data as any)?.error as string | undefined;
        if (!code && error) {
          try { code = (await (error as any).context?.json())?.error; } catch { /* segue o genérico */ }
        }
        throw new Error(code === "magic_link_rate_limited" ? code : "auth_failed");
      }
      setLinkSentTo(email.trim());
    } catch (err) {
      console.error("[ENTRAR] link por e-mail falhou", err);
      toast({
        variant: "destructive",
        title: err instanceof Error && err.message === "magic_link_rate_limited"
          ? t("entrar.magic_link_limit")
          : t("entrar.login_error"),
      });
    } finally {
      setBusy(null);
    }
  };

  // "Bem-vindo de volta!": só entra na conta por e-mail. NÃO guarda escolha de clube nem grava voto.
  const welcomeMagic = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) return;
    setBusy("magic");
    try {
      const { data, error } = await supabase.functions.invoke("heart-club-auth", {
        body: { email: email.trim(), redirectOrigin: window.location.origin },
      });
      if (error || (data && (data as any).error)) {
        // 429 do limite de links (magic_link_rate_limited) vem no corpo do erro;
        // preserva o código para o aviso específico lá no catch.
        let code = (data as any)?.error as string | undefined;
        if (!code && error) {
          try { code = (await (error as any).context?.json())?.error; } catch { /* segue o genérico */ }
        }
        throw new Error(code === "magic_link_rate_limited" ? code : "auth_failed");
      }
      setLinkSentTo(email.trim());
    } catch (err) {
      console.error("[ENTRAR] link por e-mail (volta) falhou", err);
      toast({
        variant: "destructive",
        title: err instanceof Error && err.message === "magic_link_rate_limited"
          ? t("entrar.magic_link_limit")
          : t("entrar.login_error"),
      });
    } finally {
      setBusy(null);
    }
  };

  if (!isAuthReady || isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // Sessão ativa e voto feito: vai direto ao painel, sem mostrar nada da porta de entrada (o redirecionamento está nos efeitos acima).
  if (isAuthenticated && hasVoted && !isMaster && !sim) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg" data-testid="entrar-redirecting">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  // ── LOGO PARADO (sem vídeo: nada pesado no primeiro carregamento)
  if (stage === "intro") {
    return (
      <div
        className="fixed inset-0 z-[9999] flex items-center justify-center bg-hc-bg"
        onClick={finishIntro}
        data-testid="entrar-intro"
      >
        <img src={logo} alt="Heart Club" className="h-40 w-40 object-contain sm:h-48 sm:w-48" />
      </div>
    );
  }

  const pickLayout = stage === "pick" && !showWelcomeBack && !signinMode;
  const loginLayout = stage === "login" && !!heartClub;
  const accountLayout = stage === "pick" && (showWelcomeBack || signinMode);
  // "Qual é o time do SEU CORAÇÃO?": as 2 últimas palavras em laranja
  const titleWords = t("entrar.pick_title").split(" ");
  const titleHead = titleWords.length >= 3 ? titleWords.slice(0, -2).join(" ") + " " : "";
  const titleTail = titleWords.length >= 3 ? titleWords.slice(-2).join(" ") : t("entrar.pick_title");
  const clubLabel = clubDisplayName(heartClub?.name);
  const clubPalette = fetchedTeam.palette.hasColors ? fetchedTeam.palette : teamPalette(heartClub); // cor principal no cartão, secundárias nas 3 listras

  // Logo do Heart Club (o original, sempre) + idioma
  const brand = <img src={logo} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" data-testid="entrar-logo" />;
  const footer = (
    <footer className="mx-auto mt-14 hidden max-w-container flex-wrap justify-between gap-3 px-8 pb-8 pt-6 text-sm text-hc-faint lg:flex">
      <span>Heart Club © {new Date().getFullYear()}</span>
      <div className="flex gap-5">
        <Link to="/privacidade" className="text-hc-muted hover:text-hc-text">{t("entrar.footer_privacy")}</Link>
        <Link to="/termos" className="text-hc-muted hover:text-hc-text">{t("entrar.footer_terms")}</Link>
      </div>
    </footer>
  );

  // Cartão "Seu voto" na cor do clube escolhido (tela 02)
  const voteCard = () =>
    heartClub && (
      <div
        className="relative flex items-center gap-3.5 overflow-hidden rounded-[22px] p-[18px] lg:gap-6 lg:rounded-hero lg:p-8"
        style={{ backgroundColor: clubPalette.primary, color: clubPalette.onPrimary }}
        data-testid="entrar-vote-card"
      >
        <TeamStripes palette={clubPalette} testId="entrar-vote-stripes" />
        <div className="relative z-10 h-[58px] w-[58px] flex-none rounded-full p-1.5 shadow-crest lg:h-[110px] lg:w-[110px] lg:p-[13px]" style={{ background: crestPlateBg(clubPalette) }}>
          <ClubLogo src={fetchedTeam.crest || heartClub.logo} alt={t("entrar.crest_alt", { club: clubLabel })} clubName={heartClub.name} size="md" className="h-full w-full sm:h-full sm:w-full" />
        </div>
        <div className="relative z-10 min-w-0 flex-1" data-testid="entrar-chosen-club">
          <div className="text-xs font-semibold uppercase tracking-[.06em] opacity-90 lg:text-sm">{t("entrar.your_vote")}</div>
          <div className="font-display text-[38px] font-extrabold uppercase leading-[.92] [overflow-wrap:anywhere] lg:text-[64px]">{clubLabel}</div>
          <button
            type="button"
            onClick={changeClub}
            className="hc-press mt-2 inline-flex items-center gap-1.5 rounded-full bg-black/30 px-3.5 py-[7px] text-[13px] font-semibold text-white"
          >
            {t("entrar.change_club")}
          </button>
        </div>
      </div>
    );

  // Google + divisor (tela 02 e "entre na sua conta")
  const googleBlock = (
    <>
      <button
        type="button"
        onClick={onGoogleClick}
        disabled={!!busy}
        className="hc-press flex h-14 w-full items-center justify-center gap-3 rounded-full bg-white text-base font-semibold text-[#111] disabled:opacity-60"
      >
        {busy === "google" ? <Loader2 className="h-5 w-5 animate-spin" /> : <GoogleIcon />}
        {t("entrar.google")}
      </button>
      {iosHint && inApp.inApp && inApp.platform === "ios" && (
        <p
          className="mt-3 w-full rounded-field border border-hc-orange/35 bg-hc-orange-bg-2 p-3 text-center text-sm font-semibold text-hc-text"
          data-testid="inapp-ios"
          role="status"
        >
          {t("entrar.inapp_ios_tap")}
        </p>
      )}
      <div className="my-[22px] flex items-center gap-3 text-[13px] text-hc-muted">
        <span className="h-px flex-1 bg-white/10" />
        {t("entrar.or_email")}
        <span className="h-px flex-1 bg-white/10" />
      </div>
    </>
  );

  // Campo de e-mail + ajuda + botão (ou o card de sucesso depois de enviar)
  const emailForm = (onSubmit: (e: React.FormEvent) => void, captureOnBlur: boolean) =>
    linkSentTo ? (
      <div className="flex items-start gap-3 rounded-[18px] border border-hc-success/35 bg-hc-success-bg p-4 text-[15px] text-hc-success-text" role="status" data-testid="entrar-link-sent">
        <CheckCircle2 className="mt-0.5 h-5 w-5 flex-none text-hc-success" aria-hidden />
        <span>
          {t("entrar.link_sent_to", { email: linkSentTo })}
          <span className="mt-1.5 block text-[13px] opacity-90" data-testid="entrar-link-sent-spam-hint">
            {t("entrar.link_sent_spam_hint")}
          </span>
        </span>
      </div>
    ) : (
      <form onSubmit={onSubmit}>
        <label htmlFor="entrar-email" className="mb-2 block text-sm font-semibold text-hc-text-2">
          {t("entrar.email_label")}
        </label>
        <div className="flex h-14 items-center gap-3 rounded-input-lg border-[1.5px] border-hc-orange bg-hc-surface px-[18px] text-hc-muted">
          <Mail className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
          <input
            id="entrar-email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            onBlur={captureOnBlur ? captureTypedEmail : undefined}
            placeholder={t("entrar.email_placeholder")}
            className="min-w-0 flex-1 bg-transparent text-base text-hc-text outline-none placeholder:text-hc-muted"
          />
        </div>
        <p className="mx-0.5 mt-2 text-[13px] text-hc-muted">{t("entrar.email_help")}</p>
        <button
          type="submit"
          disabled={!!busy || !email.trim()}
          className="hc-press mt-4 flex h-14 w-full items-center justify-center gap-2 rounded-full bg-hc-surface-3 text-base font-bold text-hc-text disabled:opacity-50"
        >
          {busy === "magic" ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
          {t("entrar.send_link")}
        </button>
      </form>
    );

  const legal = (
    <>
      <p className="mt-5 text-[13px] leading-normal text-hc-muted" data-testid="entrar-terms-notice">
        {t("entrar.terms_notice_pre")}
        <Link to="/termos" target="_blank" className="text-hc-orange-text underline">
          {t("entrar.terms_link")}
        </Link>
        {t("entrar.terms_and")}
        <Link to="/privacidade" target="_blank" className="text-hc-orange-text underline">
          {t("entrar.privacy_link")}
        </Link>
        .
      </p>
      <p className="mt-4 flex items-center gap-2 text-[13px] text-hc-muted">
        <Lock className="h-4 w-4 flex-none" strokeWidth={1.8} aria-hidden />
        {t("entrar.privacy_line")}
      </p>
    </>
  );

  // ── TELA 01 · ENTRADA: escolher o time (tocar no time já abre as opções de entrar — sem segundo botão)
  if (pickLayout) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-hc-bg text-hc-text" data-testid="entrar-pick">
        <header className="mx-auto flex max-w-container items-center justify-between px-5 pt-4 lg:px-8 lg:pt-5">
          {brand}
          <div className="flex items-center gap-2.5" data-testid="entrar-lang">
            <LanguageSwitcher variant="pill" />
            <button
              type="button"
              onClick={() => setSigninMode(true)}
              className="hc-press hidden rounded-full border border-white/[.16] px-5 py-2.5 text-[15px] font-semibold text-hc-text lg:block"
            >
              {t("entrar.header_signin")}
            </button>
          </div>
        </header>

        <main className="mx-auto max-w-container px-5 pb-[110px] pt-4 lg:flex lg:flex-wrap lg:items-center lg:gap-12 lg:px-8 lg:pb-0 lg:pt-10">
          <section className="min-w-0 lg:flex-[1_1_440px]">
            <StepIndicator step={1} label={t("entrar.step", { n: 1 })} />
            <h1 className="mt-3 font-display text-[42px] font-extrabold uppercase leading-[.95] lg:mt-5 lg:text-[96px] lg:leading-[.9]">
              {titleHead}
              <span className="text-hc-orange">{titleTail}</span>
            </h1>
            <p className="mt-2.5 text-base text-hc-text-3 lg:hidden">{t("entrar.pick_sub")}</p>
            <p className="mt-5 hidden max-w-[480px] text-[19px] text-hc-text-3 lg:block">{t("entrar.pick_sub_desktop")}</p>
            <div className="mt-8 hidden flex-wrap gap-7 lg:flex" data-testid="entrar-perks">
              {[
                { icon: Check, text: t("entrar.perk_free") },
                { icon: Users, text: t("entrar.perk_one") },
                { icon: Lock, text: t("entrar.perk_data") },
              ].map(({ icon: Icon, text }) => (
                <div key={text} className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
                    <Icon className="h-5 w-5" strokeWidth={2} aria-hidden />
                  </span>
                  <span className="whitespace-pre-line text-[15px] text-hc-text-2">{text}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="mt-4 min-w-0 lg:mt-0 lg:flex-[1_1_460px] lg:rounded-hero lg:border lg:border-white/[.07] lg:bg-hc-surface lg:p-7">
            <div className="relative">
              <label className="flex h-14 items-center gap-3 rounded-input-lg border border-white/10 bg-hc-surface px-[18px] text-hc-muted">
                <Search className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
                <input
                  value={heartSearch.query}
                  onChange={(e) => heartSearch.setQuery(e.target.value)}
                  onFocus={() => heartSearch.setOpen(true)}
                  onBlur={() => setTimeout(() => heartSearch.setOpen(false), 200)}
                  placeholder={t("entrar.search_placeholder")}
                  aria-label={t("entrar.search_aria")}
                  className="min-w-0 flex-1 bg-transparent text-base text-hc-text outline-none placeholder:text-hc-muted"
                />
              </label>
              <ResultsList
                results={heartSearch.results}
                loading={heartSearch.loading}
                open={heartSearch.open && heartSearch.query.trim().length >= 3} // sem "Nenhum clube encontrado" antes de digitar
                onPick={pickHeart}
              />
            </div>

            {/* clube escolhido pela busca e que não está na grade: aparece aqui marcado */}
            {heartClub && !popularIds.includes(heartClub.id) && (
              <div className="mt-3 flex items-center gap-3 rounded-row border-2 border-hc-orange bg-hc-surface-2 p-3" data-testid="entrar-picked-row">
                <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/[.06] p-1">
                  <ClubLogo src={heartClub.logo} alt={t("entrar.crest_alt", { club: clubLabel })} clubName={heartClub.name} size="sm" className="h-full w-full sm:h-full sm:w-full" />
                </span>
                <span className="min-w-0 flex-1 truncate text-[15px] font-bold">{clubLabel}</span>
                <span className="grid h-6 w-6 place-items-center rounded-full bg-hc-orange text-hc-bg">
                  <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden />
                </span>
              </div>
            )}

            <PopularClubs onPick={pickHeart} selectedId={heartClub?.id ?? null} onLoaded={setPopularIds} />
          </section>
        </main>
        {footer}

        {/* barra fixa (celular): só o atalho "já votei" — o voto não tem segundo botão */}
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[.07] bg-hc-bg px-5 pt-3.5 lg:hidden" style={{ paddingBottom: "calc(14px + env(safe-area-inset-bottom))" }}>
          <p className="text-center text-sm text-hc-muted">
            {t("entrar.already_voted")}{" "}
            <button type="button" onClick={() => setSigninMode(true)} className="font-semibold text-hc-orange-text">
              {t("entrar.signin_link")}
            </button>
          </p>
        </div>
      </div>
    );
  }

  // ── TELA 02 · CONFIRMAR VOTO (e, no mesmo visual, "Entre na sua conta" / "Bem-vindo de volta")
  const backTo = loginLayout ? () => setStage("pick") : signinMode && !showWelcomeBack ? () => setSigninMode(false) : null;
  return (
    <div
      className="min-h-screen w-full max-w-full overflow-x-hidden bg-hc-bg text-hc-text"
      data-testid={loginLayout ? "entrar-login" : showWelcomeBack ? "entrar-welcome-back" : "entrar-signin"}
    >
      <header className="mx-auto flex max-w-container items-center justify-between px-5 pt-5 lg:px-8">
        <div className="flex items-center gap-3">
          {backTo ? (
            <button
              type="button"
              onClick={backTo}
              aria-label={t("entrar.back_aria")}
              className="hc-press grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 text-hc-text"
            >
              <ChevronLeft className="h-5 w-5" strokeWidth={2} aria-hidden />
            </button>
          ) : (
            brand
          )}
          {backTo && <span className="hidden lg:block">{brand}</span>}
        </div>
        <div className="flex items-center gap-2.5">
          {loginLayout && <StepIndicator step={2} />}
          <span className="hidden lg:block">
            <LanguageSwitcher variant="pill" />
          </span>
        </div>
      </header>

      <main className="mx-auto max-w-container px-5 pb-10 pt-5 lg:flex lg:flex-wrap lg:items-start lg:gap-12 lg:px-8 lg:pt-10">
        {loginLayout && (
          <section className="min-w-0 lg:flex lg:flex-[1_1_440px] lg:flex-col lg:gap-5">
            {voteCard()}
            <div className="hidden rounded-card-lg border border-white/[.07] bg-hc-surface p-7 lg:block" data-testid="entrar-after">
              <h3 className="mb-4 font-display text-2xl font-bold uppercase">{t("entrar.after_title")}</h3>
              {[1, 2, 3].map((n) => (
                <div key={n} className="flex items-start gap-3.5 py-2.5">
                  <span
                    className={`grid h-9 w-9 flex-none place-items-center rounded-full font-display text-lg font-extrabold ${
                      n === 1 ? "bg-hc-orange text-hc-on-orange" : "bg-hc-surface-4"
                    }`}
                  >
                    {n}
                  </span>
                  <div>
                    <div className="font-semibold">{t(`entrar.after_${n}_t`)}</div>
                    <div className="text-sm text-hc-muted">{t(`entrar.after_${n}_d`)}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        <section
          className={`min-w-0 ${loginLayout ? "mt-7 lg:mt-0 lg:flex-[1_1_440px]" : "mx-auto max-w-[520px] lg:flex-[0_1_520px]"} lg:rounded-hero lg:border lg:border-white/[.07] lg:bg-hc-surface lg:p-9`}
        >
          {accountLayout && showWelcomeBack && votedInfo?.clubName && (
            <div className="mb-5 grid h-24 w-24 place-items-center rounded-full bg-white p-3 shadow-crest" data-testid="entrar-welcome-crest">
              <ClubLogo src={votedInfo.logo} alt={votedInfo.clubName} clubName={votedInfo.clubName} size="xl" className="h-full w-full sm:h-full sm:w-full" />
            </div>
          )}
          <h1 className="font-display text-[40px] font-extrabold uppercase leading-[.95] lg:text-[52px]">
            {loginLayout
              ? t("entrar.confirm_title")
              : showWelcomeBack
                ? votedInfo?.clubName
                  ? t("entrar.back_title_club", { club: votedInfo.clubName })
                  : t("entrar.back_title")
                : t("entrar.signin_title")}
          </h1>
          <p className="mb-6 mt-2.5 text-base text-hc-text-3 lg:mb-7 lg:mt-3 lg:text-[17px]">
            {loginLayout ? t("entrar.confirm_sub") : showWelcomeBack ? t("entrar.back_sub") : t("entrar.signin_sub")}
          </p>
          {accountLayout && showWelcomeBack && votedInfo?.email && (
            <p className="-mt-3 mb-5 text-[13px] text-hc-muted" data-testid="entrar-masked-email">
              {t("entrar.back_account", { email: votedInfo.email })}
            </p>
          )}

          {googleBlock}
          {emailForm(loginLayout ? loginMagic : welcomeMagic, loginLayout)}
          {loginLayout && legal}
          {!loginLayout && (
            <p className="mt-4 flex items-center gap-2 text-[13px] text-hc-muted">
              <Lock className="h-4 w-4 flex-none" strokeWidth={1.8} aria-hidden />
              {t("entrar.privacy_line")}
            </p>
          )}

          {accountLayout && showWelcomeBack && (
            <button
              type="button"
              onClick={() => {
                // "Não é você?": apaga a marca do aparelho e volta a busca normal
                clearVotedDevice();
                setVotedInfo(null);
              }}
              className="mt-6 block text-[13px] text-hc-muted underline underline-offset-2 hover:text-hc-text"
            >
              {t("entrar.back_not_you")}
            </button>
          )}
        </section>
      </main>
      {footer}
    </div>
  );
};

export default Entrar;
