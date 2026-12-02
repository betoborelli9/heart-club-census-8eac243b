/**
 * [CAMINHO/ARQUIVO]: src/pages/Dashboard.tsx
 * [MÓDULO]: DASHBOARD CALEIDOSCÓPIO — REESTRUTURAÇÃO FINAL 5.0
 * [STATUS]: PROTEÇÃO DE LINKS MASTER ADMIN (BETOBORELLI9)
 */

import { useEffect, useState } from "react";
import { LogOut, Loader2, Heart, Beaker } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { readableOnDark } from "@/lib/readable-color";
import { supabase } from "@/integrations/supabase/client";
import { CLUBS_DATA } from "@/clubes-data";
import { isMasterEmail } from "@/lib/master";
import { getSimSympathies, SIM_EVENT } from "@/lib/sim-fan";
import MasterTestPanel from "@/components/MasterTestPanel";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { useTranslation } from "react-i18next";

/* ═══════════════════════════════════════════════════════════
    MÓDULO 1: COMPONENTES DO DASHBOARD
   ═══════════════════════════════════════════════════════════ */
import { ClubSearch } from "@/components/dashboard/ClubSearch";
import ClubBanner from "@/components/dashboard/ClubBanner";
import { PageHeader } from "@/components/PageHeader";
import { TeamHeroBanner } from "@/components/TeamHeroBanner";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { usePartnerStatus } from "@/hooks/usePartnerStatus";
import MapaTorcidaCard from "@/components/dashboard/MapaTorcidaCard";
import TemporadaCard from "@/components/dashboard/TemporadaCard";
import MyClubsRow from "@/components/dashboard/MyClubsRow";
import CompleteProfileCard from "@/components/dashboard/CompleteProfileCard";
import NewsFeedCards from "@/components/dashboard/NewsFeedCards";
import RivalsColumn from "@/components/dashboard/RivalsColumn";
import SympathyAddCard from "@/components/dashboard/SympathyAddCard";
import CompetitionsPanel from "@/components/dashboard/CompetitionsPanel";
import SocialShareBanners from "@/components/dashboard/SocialShareBanners";
import ClubIdentityCard from "@/components/dashboard/ClubIdentityCard";
import MasterAlerts from "@/components/dashboard/MasterAlerts";
import { MatchCenter } from "@/components/match/MatchCenter";
import { NotificationBell } from "@/components/notifications/NotificationBell";

/* ═══════════════════════════════════════════════════════════
    MÓDULO 2: HOOKS E ASSETS
   ═══════════════════════════════════════════════════════════ */
import { useClubTheme } from "@/hooks/useClubTheme";
import logo from "@/assets/logo.png";

const Dashboard = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, profile, isLoading, isAuthReady, isAuthenticated, signOut, simActive } = useUser();
  const { heartClubName, viewedClubName, viewedClubId, setViewedClubName, isViewingHeart, ready: clubReady } = useViewedClub();

  const [heartClubData, setHeartClubData] = useState<any>(null);
  const [viewedClubData, setViewedClubData] = useState<any>(null);
  const [sympathies, setSympathies] = useState<string[]>([]);
  const [fadeKey, setFadeKey] = useState(0);
  const [viewedLogo, setViewedLogo] = useState<string | null>(null);
  const [viewedClubMeta, setViewedClubMeta] = useState<{
    apiId: string | null;
    cidade: string | null;
    pais: string | null;
    nomeCurto: string | null;
  } | null>(null);

  // TRAVA DE SEGURANÇA MASTER ADMIN
  const isMasterAdmin = isMasterEmail(user?.email);

  useEffect(() => {
    if (!isAuthReady || isLoading) return;
    if (!isAuthenticated) navigate("/login", { replace: true });
    // Master Admin entra sempre, mesmo sem perfil — navega como torcedor comum.
    else if (!profile && !isMasterAdmin) navigate("/profile-setup", { replace: true });
  }, [isAuthReady, isLoading, isAuthenticated, profile, isMasterAdmin, navigate]);

  // Nome do time do coração e do clube em exibição agora vêm do
  // ViewedClubContext (compartilhado entre Dashboard/Ranking/Mapa de Calor) —
  // aqui só busca as simpatias, que são exclusivas desta página.
  useEffect(() => {
    const loadSympathies = async () => {
      if (!user) return;
      // Teste do Master: as simpatias são as que o "torcedor novo" escolheu na entrada.
      if (simActive) {
        setSympathies(getSimSympathies());
        return;
      }
      const { data } = await supabase
        .from("votos")
        .select("sympathy_1, sympathy_2, sympathy_3, sympathy_4")
        .eq("user_id", user.id)
        .eq("is_original_vote", true)
        .maybeSingle();
      if (data) {
        setSympathies([data.sympathy_1, data.sympathy_2, data.sympathy_3, data.sympathy_4].filter(Boolean) as string[]);
      }
    };
    loadSympathies();
    if (!simActive) return;
    const onSim = () => setSympathies(getSimSympathies());
    window.addEventListener(SIM_EVENT, onSim);
    return () => window.removeEventListener(SIM_EVENT, onSim);
  }, [user, simActive]);

  useEffect(() => {
    if (!heartClubName) {
      setHeartClubData(null);
      return;
    }
    const info = CLUBS_DATA.find((c) => c.nome.toLowerCase() === heartClubName.toLowerCase());
    setHeartClubData(info || { nome: heartClubName });
  }, [heartClubName]);

  useEffect(() => {
    if (!viewedClubName) {
      setViewedClubData(null);
      return;
    }
    const info = CLUBS_DATA.find((c) => c.nome.toLowerCase() === viewedClubName.toLowerCase());
    setViewedClubData(info || { nome: viewedClubName });
  }, [viewedClubName]);

  useEffect(() => {
    let cancelled = false;
    const fetchLogo = async () => {
      if (!viewedClubName) {
        setViewedLogo(null);
        return;
      }
      const local = (viewedClubData as any)?.logoUrl;
      if (local) {
        setViewedLogo(local);
        return;
      }
      const { data } = await supabase
        .from("clubes_cache")
        .select("escudo_url, api_id, cidade, pais, nome_curto")
        .ilike("nome", viewedClubName)
        .maybeSingle();
      if (!cancelled) {
        setViewedLogo(data?.escudo_url || null);
        setViewedClubMeta(
          data
            ? {
                apiId: data.api_id ?? null,
                cidade: data.cidade ?? null,
                pais: data.pais ?? null,
                nomeCurto: data.nome_curto ?? null,
              }
            : null,
        );
      }
    };
    fetchLogo();
    return () => { cancelled = true; };
  }, [viewedClubName, viewedClubData]);

  const handlePickClub = (name: string, apiId?: number | null) => {
    if (name === viewedClubName) return;
    setViewedClubName(name, apiId);
    setFadeKey((k) => k + 1);
  };

  const viewedTheme = useClubTheme(viewedClubName);
  const heartTheme = useClubTheme(heartClubName);
  const primary = viewedTheme?.primaryHex || "#ff6200";
  const secondary = viewedTheme?.secondaryHex || "#000000";
  // Cor do clube para TEXTO sobre o fundo escuro (azul-marinho, preto e vinho viram uma versão clara do mesmo matiz)
  const primaryText = readableOnDark(primary);

  // Exclusivo do Master Admin: ao consultar outro clube na busca, a Dashboard
  // inteira (banner, identidade, próximo jogo) reflete o clube consultado —
  // só de exibição, o voto real (heartClubName) nunca é tocado. Para o
  // torcedor comum, banner/identidade/próximo jogo continuam presos ao
  // clube do coração de verdade, como sempre foi.
  const effectiveHeartName = isMasterAdmin ? viewedClubName : heartClubName;
  const effectiveHeartData = isMasterAdmin ? viewedClubData : heartClubData;
  const effectiveHeartTheme = isMasterAdmin ? viewedTheme : heartTheme;
  const masterTeamIdOverride =
    (isMasterAdmin && !isViewingHeart) || simActive
      ? viewedClubMeta?.apiId
        ? Number(viewedClubMeta.apiId)
        : undefined
      : undefined;
  const handleClearMasterPreview = () => {
    if (isMasterAdmin && heartClubName) handlePickClub(heartClubName);
  };

  // Visual novo: cores oficiais do time (banner do coração e do clube em exibição)
  const team = useTeamPalette(effectiveHeartName);
  const viewedTeam = useTeamPalette(viewedClubName);
  const { isPartner } = usePartnerStatus();

  if (!isAuthReady || isLoading || (!profile && !isMasterAdmin))
    return (
      <div className="h-screen flex items-center justify-center bg-background">
        <Loader2 className="animate-spin text-primary w-10 h-10" />
      </div>
    );

  // Perfil efetivo: master sem perfil ganha placeholders neutros para renderizar
  // o dashboard exatamente como o torcedor comum veria após preencher tudo.
  const effectiveProfile = profile ?? {
    nome_exibicao: "MASTER",
    cidade: "BRASIL",
    estado: "",
    nivel_embaixador: "BRONZE",
    codigo_indicacao: null as string | null,
  };

  const bannerName = effectiveHeartName || "";
  const apelido = team.nickname || bannerName || "";
  const viewedApelido = viewedTeam.nickname || viewedClubName || "";
  const city = [effectiveProfile.cidade, effectiveProfile.estado].filter(Boolean).join(", ");

  return (
    <div className="min-h-screen overflow-x-hidden bg-black pb-28 font-sans text-white">
      <style>{`
        @keyframes fadeInScale { from { opacity: 0; transform: scale(0.99) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }
        .fade-in { animation: fadeInScale 0.5s cubic-bezier(0.16, 1, 0.3, 1) forwards; }
      `}</style>

      {/* CABEÇALHO: faixa nas cores do time + barra preta (logo, idioma, notificações) */}
      <PageHeader palette={team.palette} userId={user?.id}>
        <Button variant="ghost" size="icon" onClick={() => signOut()} aria-label={t("header.logout")} title={t("header.logout")} className="rounded-full border border-white/10 bg-white/5 text-white/60 hover:text-white">
          <LogOut className="h-4 w-4" />
        </Button>
      </PageHeader>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-4">
        {/* Alertas e termômetros — SÓ Master Admin (o banco também recusa os demais) */}
        {isMasterAdmin && <MasterAlerts />}

        {/* Busca de qualquer clube do mundo */}
        <div className="mx-auto w-full max-w-xl">
          <ClubSearch onSelect={(club) => handlePickClub(club.name, club.api_id)} onClear={isMasterAdmin ? handleClearMasterPreview : undefined} />
        </div>

        {/* 1) BANNER DO CLUBE (cor principal + 3 listras nas cores secundárias do cadastro do clube) */}
        {bannerName ? (
          <TeamHeroBanner
            palette={team.palette}
            clubName={bannerName}
            crest={team.crest}
            tag={<>♥ {t("painel.heart_club")}</>}
            title={bannerName}
            footer={
              <>
                <p className="text-xl font-black leading-tight">{effectiveProfile.nome_exibicao || "TORCEDOR"}</p>
                {city && <p className="mt-0.5 text-sm opacity-90">📍 {city}</p>}
              </>
            }
          />
        ) : (
          <p className="rounded-3xl border border-white/10 bg-zinc-950 p-6 text-center text-white/60">{t("painel.pick_club")}</p>
        )}

        {/* Atalhos de gestão: só Master e Parceiro (o torcedor usa o menu de baixo) */}
        {(isMasterAdmin || isPartner) && (
          <ClubBanner
            navOnly
            clubName={bannerName || ""}
            clubData={effectiveHeartData}
            theme={effectiveHeartTheme}
            profileName={effectiveProfile.nome_exibicao || "TORCEDOR"}
            profileCity={effectiveProfile.cidade || "BRASIL"}
            profileState={effectiveProfile.estado || ""}
            ambassadorLevel={effectiveProfile.nivel_embaixador || "BRONZE"}
          />
        )}

        {/* Radar: o torcedor (ou o Master) está vendo outro clube */}
        {!isViewingHeart && viewedClubName && (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              Radar: <span className="text-white">{viewedClubName}</span>
            </p>
            <button onClick={() => heartClubName && handlePickClub(heartClubName)} className="flex items-center gap-1 text-[11px] font-black uppercase" style={{ color: team.palette.accent }}>
              <Heart className="h-3 w-3 fill-current" /> {t("navbar.back_to_heart")}
            </button>
          </div>
        )}

        <div className="grid gap-5 lg:grid-cols-2">
          <div className="min-w-0 space-y-5">
            {/* 2) INFORMAÇÕES DO TIME (cores oficiais, Corrigir, apelido, fundação, estádio, competições, feminino) */}
            {effectiveHeartName && <ClubIdentityCard clubName={effectiveHeartName} />}

            {/* 3) PRÓXIMO JOGO — só renderiza se há time e jogos no cache */}
            <section className="fade-in w-full">
              <MatchCenter userId={user?.id} teamIdOverride={masterTeamIdOverride} />
            </section>

            {/* 4) MAPA DA TORCIDA */}
            {viewedClubName && <MapaTorcidaCard clubName={viewedClubName} nickname={viewedApelido} accent={viewedTeam.palette.accent} />}
          </div>

          <div key={`col2-${fadeKey}`} className="fade-in min-w-0 space-y-5">
            {/* 5) RIVAIS NO CENSO (pódio em velas) */}
            {viewedClubName && (
              <RivalsColumn clubName={viewedClubName} refCode={effectiveProfile.codigo_indicacao} primaryColor={viewedTeam.palette.accent} />
            )}

            {/* 6) NOTÍCIAS DO TIME (3 cartões) */}
            {viewedClubName && (
              <NewsFeedCards
                variant="cards"
                teamName={viewedClubName}
                primaryColor={viewedTeam.palette.accent}
                clubMeta={viewedClubMeta}
                crest={viewedTeam.crest || viewedLogo}
                nickname={viewedApelido}
                bgColor={viewedTeam.palette.primary}
                fgColor={viewedTeam.palette.onPrimary}
                onSeeAll={() => navigate("/noticias")}
              />
            )}

            {/* 7) TEMPORADA */}
            <TemporadaCard teamId={viewedClubId ? Number(viewedClubId) : null} accent={viewedTeam.palette.accent} />
          </div>
        </div>

        {/* 8) SEUS CLUBES (só escudos: coração + simpatias) */}
        <MyClubsRow heartName={isMasterAdmin ? viewedClubName : heartClubName} sympathies={sympathies} accent={team.palette.accent} onFallbackPick={(n) => handlePickClub(n)} />

        {/* Simpatias: o torcedor adiciona até 4 (opcional). Master só no teste (simulação). */}
        {(!isMasterAdmin || simActive) && isViewingHeart && (
          <SympathyAddCard heartClubName={effectiveHeartName} sympathies={sympathies} onChanged={setSympathies} />
        )}

        {/* 9) COMPLETE SEU PERFIL (opcional) */}
        <CompleteProfileCard accent={team.palette.accent} />

        {/* Competições (tabelas): segue aqui enquanto a página Jogos e tabela não as assume */}
        {viewedClubName && (
          <section className="rounded-[28px] border border-white/10 bg-zinc-950 p-4 md:p-6">
            <CompetitionsPanel clubName={viewedClubName} teamId={viewedClubId} primaryColor={viewedTeam.palette.accent} />
          </section>
        )}
      </main>

      {/* Painel flutuante de testes — exclusivo do Master Admin */}
      <MasterTestPanel />
    </div>
  );
};

export default Dashboard;


/**
 * [RODAPÉ TÉCNICO]
 * ARQUIVO: src/pages/Dashboard.tsx
 * VERSÃO: 5.0
 * - Links 'Votação', 'Admin' e 'Fictícios' agora dependem de isMasterAdmin.
 * - Torcedor comum vê 'Embaixadores' no lugar dos links de gestão.
 * - Adicionado ícone de 'Vote' para o link de votação mestre.
 */