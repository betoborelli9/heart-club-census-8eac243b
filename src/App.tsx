/**
 * ═══════════════════════════════════════════════════════════════════
 * [CAMINHO]: src/App.tsx
 * [MÓDULO]: CORE - ROUTING SYSTEM
 * [STATUS]: PRODUÇÃO — VERSÃO 2.5 (GUARDIAO AUTH INTEGRATION)
 * [DESCRIÇÃO]:
 * Centralização de rotas do Heart Club.
 * Adicionada a rota /verify para validação de tokens do Guardião.
 * ═══════════════════════════════════════════════════════════════════
 */

/* ═══════════════════════════════════════════════════════════
    MÓDULO: IMPORTS (CORE & UI)
   ═══════════════════════════════════════════════════════════ */
import { Suspense, lazy, useEffect, useLayoutEffect, useRef, useState, type AnimationEvent, type ReactNode } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { UserProvider } from "@/contexts/UserContext";
import { ViewedClubProvider } from "@/contexts/ViewedClubContext";
import FeedbackWidget from "@/components/FeedbackWidget";
import UpdateBanner from "@/components/UpdateBanner";
import ScrollToTop from "@/components/ScrollToTop";
import AdminColorScope from "@/components/AdminColorScope";
import VoteGate from "@/components/VoteGate";
// Aviso "Instalar App" DESLIGADO a pedido do Beto (08/10/2026): só volta quando o app Android estiver público.
// Para religar: reimportar InstallAppButton de "@/components/InstallAppButton" e renderizar <InstallAppButton /> abaixo do FeedbackWidget.
import AppNavBar from "@/components/AppNavBar";
import GlobalFooter from "@/components/GlobalFooter";
import SimBanner from "@/components/entrar/SimBanner";
import TermsGuard from "@/components/TermsGuard";
import VotedDeviceMarker from "@/components/VotedDeviceMarker";
import UsersTableSync from "@/integrations/users-table/UsersTableSync";
import AccessTracker from "@/components/AccessTracker";
import FanCityFiller from "@/components/FanCityFiller";
import { AppHeader } from "@/components/hc/AppHeader";
import { useLocation } from "react-router-dom";
import { Loader2 } from "lucide-react";
import { NEW_ENTRY_FLOW_ENABLED } from "@/lib/entry-flow";

// Barra de navegação (com o link de Embaixador) escondida só nas telas de
// onboarding/fluxo especial (splash, login, profile-setup, voting, convite,
// verify) e em /debug — visível em todo o resto, inclusive /admin/*, que é
// onde estava faltando o acesso ao painel de embaixador.
const HIDE_NAV_ROUTES = ["/", "/splash", "/login", "/profile-setup", "/voting", "/convite", "/verify", "/entrar", "/confirmar-voto", "/simpatias", "/completar-perfil", "/auth/google", "/descadastrar"];
// Telas de formulário com barra própria no pé (Cancelar + Enviar): sem a barra de baixo no celular (mockup tela 10)
const HIDE_BOTTOM_NAV_ROUTES = ["/correcao"];
/**
 * Troca de página: o conteúdo novo aparece suave (só opacidade: mover a página inteira faria barras fixas pularem).
 * Não recria a página: só reinicia a animação quando o caminho muda.
 */
const PageTransition = ({ children }: { children: ReactNode }) => {
  const { pathname } = useLocation();
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove("hc-page-enter");
    void el.offsetWidth; // reinicia a animação
    el.classList.add("hc-page-enter");
  }, [pathname]);
  // Ao terminar, tira a classe: animação parada com opacidade cria uma "camada" que prendia painéis em tela cheia
  // (busca, modais) por baixo da barra de baixo.
  const done = (e: AnimationEvent<HTMLDivElement>) => {
    if (e.target === e.currentTarget) e.currentTarget.classList.remove("hc-page-enter");
  };
  return (
    <div ref={ref} onAnimationEnd={done}>
      {children}
    </div>
  );
};

/**
 * Telas do fluxo ANTIGO (/login, /voting, /splash): com o fluxo novo ligado, ninguém cai mais nelas.
 * /login abre a tela nova de entrar (Google + link por e-mail, sem pedir clube); /voting e /splash vão para "/",
 * que já manda cada um ao lugar certo (painel, confirmar voto ou entrar). Com o fluxo novo desligado, tudo volta como era.
 */
const LegacyLogin = () => {
  const { search } = useLocation();
  if (!NEW_ENTRY_FLOW_ENABLED) return <Login />;
  const params = new URLSearchParams(search);
  params.set("ja-votei", "1");
  return <Navigate to={`/entrar?${params.toString()}`} replace />;
};
const LegacyToHome = ({ old }: { old: ReactNode }) => (NEW_ENTRY_FLOW_ENABLED ? <Navigate to="/" replace /> : <>{old}</>);
/** /voting?token=… é a chegada do LINK DO E-MAIL (faz o login; só mostra a rodinha e segue). Sem token, vai para "/". */
const LegacyVoting = () => {
  const { search } = useLocation();
  if (!NEW_ENTRY_FLOW_ENABLED || new URLSearchParams(search).has("token")) return <Voting />;
  return <Navigate to="/" replace />;
};

/** Enquanto a tela carrega: fundo do app; a rodinha só aparece se demorar (evita piscar em carregamento rápido). */
const RouteFallback = () => {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setSlow(true), 450);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div className="flex min-h-screen items-center justify-center bg-hc-bg">
      {slow && <Loader2 className="h-8 w-8 animate-spin text-hc-orange" aria-label="Carregando" />}
    </div>
  );
};

const GlobalNav = () => {
  const { pathname } = useLocation();
  if (HIDE_NAV_ROUTES.includes(pathname) || HIDE_BOTTOM_NAV_ROUTES.includes(pathname) || pathname.startsWith("/time/")) return null;
  if (pathname.startsWith("/debug")) return null;
  return <AppNavBar />;
};
// Cabeçalho do computador (design novo): mesmas regras da barra de baixo
const GlobalHeader = () => {
  const { pathname } = useLocation();
  if (HIDE_NAV_ROUTES.includes(pathname) || pathname.startsWith("/time/")) return null;
  if (pathname.startsWith("/debug")) return null;
  return <AppHeader />;
};

/* ═══════════════════════════════════════════════════════════
    MÓDULO: PÁGINAS (USER & PUBLIC)
    Carregadas sob demanda (code-splitting por rota) para reduzir
    o tamanho do pacote inicial.
   ═══════════════════════════════════════════════════════════ */
const Splash = lazy(() => import("./pages/Splash"));
const Landing = lazy(() => import("./pages/Landing"));
const Login = lazy(() => import("./pages/Login"));
const Verify = lazy(() => import("./pages/Verify")); // Nova página do Guardião
const AuthGoogle = lazy(() => import("./pages/AuthGoogle")); // volta do login direto com o Google
const ProfileSetup = lazy(() => import("./pages/ProfileSetup"));
const Voting = lazy(() => import("./pages/Voting"));
const Entrar = lazy(() => import("./pages/Entrar")); // fluxo novo (escolhe o clube antes do login)
const TimeLink = lazy(() => import("./pages/TimeLink")); // QR Code / link de um clube: /time/crac-10671
const ConfirmarVoto = lazy(() => import("./pages/ConfirmarVoto"));
const SimpatiasPosVoto = lazy(() => import("./pages/SimpatiasPosVoto")); // depois do voto: até 4 times de simpatia
const CompletarPerfil = lazy(() => import("./pages/CompletarPerfil")); // "Complete o seu censo": só os dados que faltam
const Dashboard = lazy(() => import("./pages/Dashboard"));
const MapaCalor = lazy(() => import("./pages/MapaCalor"));
const Stats = lazy(() => import("./pages/Stats"));
const Ambassadors = lazy(() => import("./pages/Ambassadors"));
const Parceiro = lazy(() => import("./pages/Parceiro"));
const ParceiroRelatorio = lazy(() => import("./pages/ParceiroRelatorio"));
const Clube = lazy(() => import("./pages/Clube"));
const Jogos = lazy(() => import("./pages/Jogos"));
const Noticias = lazy(() => import("./pages/Noticias"));
const AmbassadorCenter = lazy(() => import("./pages/AmbassadorCenter"));
const Correcao = lazy(() => import("./pages/Correcao"));
const NotFound = lazy(() => import("./pages/NotFound"));
const Convite = lazy(() => import("./pages/Convite"));
const Privacy = lazy(() => import("./pages/Privacy"));
const Terms = lazy(() => import("./pages/Terms"));
const Descadastrar = lazy(() => import("./pages/Descadastrar")); // "não quero mais receber lembretes"
const PrivacyManagement = lazy(() => import("./pages/PrivacyManagement"));
const NotificationSettings = lazy(() => import("./pages/NotificationSettings"));

/* ═══════════════════════════════════════════════════════════
    MÓDULO: PÁGINAS (ADMIN & BI)
   ═══════════════════════════════════════════════════════════ */
const Admin = lazy(() => import("./pages/Admin"));
const DebugApi = lazy(() => import("./pages/DebugApi"));
const AdminIngestion = lazy(() => import("./pages/AdminIngestion"));
const ClubColors = lazy(() => import("./pages/Admin/ClubColors"));
const ClubFeminino = lazy(() => import("./pages/Admin/ClubFeminino"));
const ClubBanner = lazy(() => import("./pages/Admin/ClubBanner"));
const FanJourney = lazy(() => import("./pages/Admin/FanJourney")); // banner com QR Code de qualquer clube (dono e gestor)
const PageAudience = lazy(() => import("./pages/Admin/PageAudience")); // audiência por página, para negociar com parceiros
const GlobalBI = lazy(() => import("./pages/Admin/GlobalBI"));
const VotosFicticios = lazy(() => import("./pages/VotosFicticios"));
const MasterProfile = lazy(() => import("./pages/MasterProfile"));
const MasterVotesAdmin = lazy(() => import("./pages/MasterVotesAdmin"));

const queryClient = new QueryClient();

/* ═══════════════════════════════════════════════════════════
    MÓDULO: COMPONENTE PRINCIPAL (ROUTES)
   ═══════════════════════════════════════════════════════════ */
const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <UserProvider>
        <ViewedClubProvider>
        <UsersTableSync />
        <Toaster />
        <Sonner />
        <BrowserRouter>
          <ScrollToTop />
          <AdminColorScope />
          <AccessTracker />
          <FanCityFiller />
          <GlobalHeader />
          <Suspense fallback={<RouteFallback />}>
          <PageTransition>
          <Routes>
            {/* Fluxo Inicial e Auth */}
            <Route path="/" element={<Landing />} />
            <Route path="/splash" element={<LegacyToHome old={<Splash />} />} />
            <Route path="/login" element={<LegacyLogin />} />
            <Route path="/verify" element={<Verify />} />
            <Route path="/auth/google" element={<AuthGoogle />} />
            <Route path="/profile-setup" element={<LegacyToHome old={<ProfileSetup />} />} />

            {/* Experiência do Torcedor */}
            <Route path="/voting" element={<LegacyVoting />} />
            <Route path="/entrar" element={<Entrar />} />
            <Route path="/time/:slug" element={<TimeLink />} />
            <Route path="/confirmar-voto" element={<ConfirmarVoto />} />
            <Route path="/simpatias" element={<SimpatiasPosVoto />} />
            <Route path="/completar-perfil" element={<CompletarPerfil />} />
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/mapa-calor" element={<VoteGate><MapaCalor /></VoteGate>} />
            <Route path="/stats" element={<VoteGate><Stats /></VoteGate>} />
            <Route path="/estatisticas" element={<VoteGate><Stats /></VoteGate>} />
            <Route path="/ranking" element={<VoteGate><Stats /></VoteGate>} />
            {/* Embaixadores e Painel do embaixador viraram uma página só (visual novo): /embaixadores leva para /embaixador */}
            <Route path="/embaixadores" element={<Navigate to="/embaixador" replace />} />
            <Route path="/parceiro" element={<Parceiro />} />
            <Route path="/parceiro/relatorio" element={<ParceiroRelatorio />} />
            <Route path="/clube/:teamId" element={<Clube />} />
            <Route path="/jogos" element={<Jogos />} />
            <Route path="/noticias" element={<Noticias />} />
            <Route path="/embaixador" element={<AmbassadorCenter />} />
            <Route path="/painel-embaixador" element={<AmbassadorCenter />} />
            <Route path="/correcao" element={<Correcao />} />
            <Route path="/convite" element={<Convite />} />

            {/* LGPD — Privacidade e Termos (públicos) */}
            <Route path="/privacidade" element={<Privacy />} />
            <Route path="/termos" element={<Terms />} />
            <Route path="/descadastrar" element={<Descadastrar />} />
            <Route path="/gerenciar-dados" element={<PrivacyManagement />} />
            <Route path="/notificacoes" element={<NotificationSettings />} />

            {/* 👑 Gestão Administrativa e BI */}
            <Route path="/admin" element={<Admin />} />
            <Route path="/debug-api" element={<DebugApi />} />
            <Route path="/admin-ingestion" element={<AdminIngestion />} />
            <Route path="/admin/cores" element={<ClubColors />} />
            <Route path="/admin/feminino" element={<ClubFeminino />} />
            <Route path="/admin/banner" element={<ClubBanner />} />
            <Route path="/admin/torcedores" element={<FanJourney />} />
            <Route path="/admin/audiencia" element={<PageAudience />} />
            <Route path="/admin/global" element={<GlobalBI />} />
            <Route path="/admin/votos-ficticios" element={<VotosFicticios />} />
            <Route path="/master/perfil" element={<MasterProfile />} />
            <Route path="/master/votos" element={<MasterVotesAdmin />} />

            {/* Tratamento de Erros */}
            <Route path="*" element={<NotFound />} />
          </Routes>
          </PageTransition>
          </Suspense>
          <FeedbackWidget />
          <UpdateBanner />
          <GlobalNav />
          <GlobalFooter />
          <SimBanner />
          <TermsGuard />
          <VotedDeviceMarker />
        </BrowserRouter>
        </ViewedClubProvider>
      </UserProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;

/**
 * ═══════════════════════════════════════════════════════════════════
 * [RODAPÉ TÉCNICO]
 * - Rota /verify adicionada para suporte ao Magic Link próprio.
 * - Página Verify incluída no HIDE_NAV_ROUTES para consistência visual.
 * - Preservada a estrutura Master de Admin e BI do Beto Borelli.
 * ═══════════════════════════════════════════════════════════════════
 */