/**
 * [CAMINHO/ARQUIVO]: src/pages/Dashboard.tsx
 * [MÓDULO]: INÍCIO (/dashboard) — design novo igual ao mockup aprovado (tela 04).
 * Ordem: topo (celular) → saudação → hero do clube + próximo jogo → seus clubes → rivais · notícias · tabela → mais do seu clube.
 * Ferramentas do Master (alertas, consultar outro clube, painel de testes) e atalhos do Parceiro continuam.
 */

import { useEffect, useState } from "react";
import { Loader2, Heart, MapPin } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { supabase } from "@/integrations/supabase/client";
import { CLUBS_DATA } from "@/clubes-data";
import { isMasterEmail } from "@/lib/master";
import { NEW_ENTRY_FLOW_ENABLED } from "@/lib/entry-flow";
import { getSimSympathies, SIM_EVENT } from "@/lib/sim-fan";
import MasterTestPanel from "@/components/MasterTestPanel";
import { useTranslation } from "react-i18next";

/* ═══════════════════════════════════════════════════════════
    MÓDULO 1: COMPONENTES DO INÍCIO (design novo, mockup aprovado — tela 04)
   ═══════════════════════════════════════════════════════════ */
import { ClubSearch } from "@/components/dashboard/ClubSearch";
import ClubBanner from "@/components/dashboard/ClubBanner";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { usePartnerStatus } from "@/hooks/usePartnerStatus";
import CensusInviteCard from "@/components/dashboard/CensusInviteCard";
import { censusSeen, censusStatus } from "@/lib/profile-completion";
import NewsFeedCards from "@/components/dashboard/NewsFeedCards";
import MasterAlerts from "@/components/dashboard/MasterAlerts";
import { InicioTopBar } from "@/components/inicio/InicioTopBar";
import { InicioHero, heroStats } from "@/components/inicio/InicioHero";
import { ProximoJogoCard, ProximoJogoExtras, ProximoJogoTitle } from "@/components/inicio/ProximoJogoCard";
import { SeusClubes } from "@/components/inicio/SeusClubes";
import { SeguirInstagram } from "@/components/inicio/SeguirInstagram";
import { RivaisCard } from "@/components/inicio/RivaisCard";
import { TabelaCard } from "@/components/inicio/TabelaCard";
import { FichaCard } from "@/components/inicio/FichaCard";
import { useClubCompetitions } from "@/hooks/useDayGames";
import { competitionName } from "@/lib/table-view";

/* ═══════════════════════════════════════════════════════════
    MÓDULO 2: HOOKS
   ═══════════════════════════════════════════════════════════ */
import { useClubTheme } from "@/hooks/useClubTheme";
import { useHeartClubFixture } from "@/hooks/useHeartClubFixture";
import { useRivals } from "@/hooks/useRivals";
import { useClubRank } from "@/hooks/useClubRank";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import { useOpenClub } from "@/hooks/useOpenClub";
import { cityUF, clubDisplayName } from "@/lib/display-names";


/** "Bom dia" até 12h, "Boa tarde" até 18h, "Boa noite" depois (TELAS.md, tela 04). */
export function greetingKey(hour: number) {
  return hour < 12 ? "inicio.good_morning" : hour < 18 ? "inicio.good_afternoon" : "inicio.good_evening";
}

const Dashboard = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { user, profile, isLoading, isAuthReady, isAuthenticated, simActive, hasVoted } = useUser();
  const { heartClubName, viewedClubName, viewedClubId, setViewedClubName, isViewingHeart, ready: clubReady } = useViewedClub();

  const [heartClubData, setHeartClubData] = useState<any>(null);
  const [viewedClubData, setViewedClubData] = useState<any>(null);
  const [sympathies, setSympathies] = useState<string[]>([]);
  const [fadeKey, setFadeKey] = useState(0);
  // Torcedor: tocar numa simpatia em "Seus clubes" troca o Início para aquele clube (notícias, tabela, rivais, próximo jogo).
  // Só exibição e só nesta página: o voto (coração) e o clube das outras telas não mudam.
  const [sympView, setSympView] = useState<{ name: string; apiId: number | null } | null>(null);
  const [viewedLogo, setViewedLogo] = useState<string | null>(null);
  const [clubMeta, setViewedClubMeta] = useState<{
    club: string;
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
    // Fluxo novo: sem a tela antiga de perfil; os dados básicos e os Termos são pedidos aqui no painel
    // (cartões de completar o perfil). Fluxo antigo: sem perfil vai para /profile-setup (Master entra sempre).
    else if (!NEW_ENTRY_FLOW_ENABLED && !profile && !isMasterAdmin) navigate("/profile-setup", { replace: true });
  }, [isAuthReady, isLoading, isAuthenticated, profile, isMasterAdmin, navigate]);

  // Quem já votou e ainda deve respostas vê "Complete o seu censo" UMA vez ao voltar; depois fica só o convite abaixo.
  // Nunca no Master nem antes do aceite dos Termos (o TermsGuard cuida disso primeiro).
  useEffect(() => {
    if (!isAuthReady || isLoading || !user || !profile || !hasVoted || simActive || isMasterAdmin) return;
    if (!(profile as any).terms_accepted_at || censusStatus(profile).complete || censusSeen(user.id)) return;
    navigate("/completar-perfil", { replace: true });
  }, [isAuthReady, isLoading, user, profile, hasVoted, simActive, isMasterAdmin, navigate]);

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

  // Clube mostrado no Início: o do coração (o Master pode consultar outro clube pela busca de admin)
  const shownName = isMasterEmail(user?.email) ? viewedClubName : sympView?.name || heartClubName;
  useEffect(() => {
    let cancelled = false;
    const fetchLogo = async () => {
      if (!shownName) {
        setViewedLogo(null);
        return;
      }
      const local = isMasterEmail(user?.email)
        ? (viewedClubData as any)?.logoUrl
        : sympView
          ? CLUBS_DATA.find((c) => c.nome.toLowerCase() === sympView.name.toLowerCase())?.logoUrl
          : (heartClubData as any)?.logoUrl;
      // escudo local já aparece; os dados do clube (api_id, cidade, país) seguem da busca abaixo, para as notícias e o
      // próximo jogo serem sempre do clube mostrado (antes ficavam os do clube anterior).
      if (local) setViewedLogo(local);
      const { data } = await supabase
        .from("clubes_cache")
        .select("escudo_url, api_id, cidade, pais, nome_curto")
        .ilike("nome", shownName)
        .maybeSingle();
      if (!cancelled) {
        setViewedLogo(local || data?.escudo_url || null);
        setViewedClubMeta(
          data
            ? {
                club: shownName,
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
  }, [shownName, viewedClubData, heartClubData, user?.email, sympView]);

  const handlePickClub = (name: string, apiId?: number | null) => {
    if (name === viewedClubName) return;
    setViewedClubName(name, apiId);
    setFadeKey((k) => k + 1);
  };

  const viewedTheme = useClubTheme(viewedClubName);
  const heartTheme = useClubTheme(heartClubName);

  // Exclusivo do Master Admin: ao consultar outro clube na busca, a Dashboard
  // inteira (banner, identidade, próximo jogo) reflete o clube consultado —
  // só de exibição, o voto real (heartClubName) nunca é tocado. Para o
  // torcedor comum, banner/identidade/próximo jogo continuam presos ao
  // clube do coração de verdade, como sempre foi.
  const viewingSymp = !isMasterAdmin && !!sympView && sympathies.includes(sympView.name);
  const effectiveHeartName = isMasterAdmin ? viewedClubName : viewingSymp ? sympView!.name : heartClubName;
  const effectiveHeartData = isMasterAdmin ? viewedClubData : heartClubData;
  const effectiveHeartTheme = isMasterAdmin ? viewedTheme : heartTheme;
  // dados do cadastro só valem se forem do clube que está na tela
  const viewedClubMeta = clubMeta && clubMeta.club === effectiveHeartName ? clubMeta : null;
  const handleClearMasterPreview = () => {
    if (isMasterAdmin && heartClubName) handlePickClub(heartClubName);
  };

  // Visual novo: cores oficiais, escudo, apelido, estádio do time mostrado
  const team = useTeamPalette(effectiveHeartName);
  // Clube diferente do voto (consulta do Master, simpatia ou teste): usa SÓ o número dele (o da busca vem primeiro).
  // Sem número, fica sem jogo; nunca cai no time do coração.
  const otherClub = simActive || viewingSymp || (isMasterAdmin && !isViewingHeart);
  const otherTeamId = otherClub
    ? (viewingSymp ? sympView!.apiId : viewedClubId) || team.apiId || (viewedClubMeta?.apiId ? Number(viewedClubMeta.apiId) : null)
    : null;
  const { isPartner } = usePartnerStatus();
  const fixture = useHeartClubFixture(otherClub ? undefined : user?.id, otherTeamId);
  const fx = { ...fixture, loading: fixture.loading || (otherClub && !otherTeamId && !team.loaded) };
  const rivalsData = useRivals(effectiveHeartName);
  const rank = useClubRank(effectiveHeartName);
  const showNumbers = useVoteNumbers();
  const { openClub, busy: openingClub } = useOpenClub();
  // Ficha do clube: competições em andamento do clube mostrado
  const fichaComps = useClubCompetitions(team.loaded ? effectiveHeartName || null : null, otherTeamId ?? team.apiId);

  if (!isAuthReady || isLoading || (!profile && !isMasterAdmin))
    return (
      <div className="flex h-screen items-center justify-center bg-hc-bg">
        <Loader2 className="h-10 w-10 animate-spin text-hc-orange" />
      </div>
    );

  // Perfil efetivo: master sem perfil ganha placeholders neutros para renderizar
  // o Início exatamente como o torcedor comum veria após preencher tudo.
  const effectiveProfile = profile ?? {
    nome_exibicao: "MASTER",
    cidade: "",
    estado: "",
    nivel_embaixador: "BRONZE",
    codigo_indicacao: null as string | null,
  };

  const bannerName = effectiveHeartName || "";
  const apelido = team.nickname || clubDisplayName(bannerName);
  const where = cityUF(effectiveProfile.cidade, effectiveProfile.estado);
  const stats = heroStats({ t, showNumbers, votes: rank?.votes ?? (rivalsData.ownVotes || null), total: rank?.total ?? 0, rankGlobal: rank?.position ?? null });
  const upcoming = fx.upcoming;
  const opponent = upcoming && fx.teamId ? (upcoming.home.id === fx.teamId ? upcoming.away : upcoming.home) : null;
  const firstGame = !!upcoming && /(^|\D)1$/.test(String(upcoming.league.round || "").trim());
  const canAddSympathy = !isMasterAdmin || simActive;

  return (
    <div className="min-h-screen overflow-x-hidden bg-hc-bg text-hc-text">
      <main className="mx-auto max-w-container space-y-7 px-5 pt-5 lg:space-y-7 lg:px-8 lg:pt-14">
        <InicioTopBar />

        {/* Alertas e termômetros — SÓ Master Admin (o banco também recusa os demais) */}
        {isMasterAdmin && <MasterAlerts />}
        {!isMasterAdmin && profile?.role === "gestor" && <MasterAlerts readOnly />}

        {/* Ferramenta do Master: consultar outro clube no Início (o torcedor usa a busca do topo, que abre a Página do clube) */}
        {isMasterAdmin && (
          <div className="mx-auto w-full max-w-xl">
            <ClubSearch onSelect={(club) => handlePickClub(club.name, club.api_id)} onClear={handleClearMasterPreview} />
          </div>
        )}
        {isMasterAdmin && !isViewingHeart && viewedClubName && (
          <div className="flex items-center justify-between gap-4 rounded-field border border-white/[.07] bg-hc-surface px-4 py-3">
            <p className="text-[13px] font-semibold text-hc-muted">
              Radar: <span className="text-hc-text">{clubDisplayName(viewedClubName)}</span>
            </p>
            <button onClick={() => heartClubName && handlePickClub(heartClubName)} className="flex items-center gap-1 text-[13px] font-bold text-hc-orange-text">
              <Heart className="h-3 w-3 fill-current" /> {t("navbar.back_to_heart")}
            </button>
          </div>
        )}

        {/* Atalhos de gestão: só Master e Parceiro */}
        {(isMasterAdmin || isPartner) && (
          <ClubBanner
            navOnly
            clubName={bannerName}
            clubData={effectiveHeartData}
            theme={effectiveHeartTheme}
            profileName={effectiveProfile.nome_exibicao || "TORCEDOR"}
            profileCity={effectiveProfile.cidade || "BRASIL"}
            profileState={effectiveProfile.estado || ""}
            ambassadorLevel={effectiveProfile.nivel_embaixador || "BRONZE"}
          />
        )}

        {/* SAUDAÇÃO */}
        <div className="lg:flex lg:items-end lg:justify-between" data-testid="inicio-saudacao">
          <div>
            <p className="text-[16px] text-hc-text-2 lg:text-[18px]">{t(greetingKey(new Date().getHours()))}</p>
            {apelido && <h1 className="mt-1 font-display text-[36px] font-extrabold uppercase leading-none lg:text-[62px]">{t("inicio.fan_of", { club: apelido })}</h1>}
          </div>
          {where && (
            <p className="mt-2 flex items-center gap-1.5 text-[15px] text-hc-text-2 lg:mt-0 lg:pb-2 lg:text-[17px]" data-testid="inicio-local">
              <MapPin className="h-4 w-4" aria-hidden /> {where}
            </p>
          )}
        </div>

        {/* "Seu perfil está X% completo": até completar, sem bloquear nada (substitui os dois cartões do fim da página) */}
        {!isMasterAdmin && <CensusInviteCard />}

        {/* Convite discreto para seguir o Heart Club no Instagram (some ao seguir ou fechar) */}
        <SeguirInstagram />

        {/* HERO (2/3) + PRÓXIMO JOGO (1/3); a Ficha do clube fica logo abaixo do hero (no computador, numa faixa embaixo dos dois) */}
        {bannerName ? (
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,470px)]">
            <InicioHero
              clubName={bannerName}
              palette={team.palette}
              crest={team.crest || viewedLogo}
              details={[]}
              stats={stats}
              loaded={team.loaded}
              onProfile={() => openClub({ name: bannerName, api_id: team.apiId })}
              profileBusy={openingClub === bannerName}
              sympathy={viewingSymp || (isMasterAdmin && !!effectiveHeartName && sympathies.includes(effectiveHeartName))}
            />
            <FichaCard
              info={team}
              competitions={fichaComps.competitions.map((c) => competitionName(c))}
              onFix={!viewingSymp && isViewingHeart ? () => navigate("/correcao") : undefined}
              className="-mt-3 lg:order-last lg:col-span-2 lg:mt-0"
            />
            <div>
              <ProximoJogoTitle />
              <ProximoJogoCard fx={fx} />
            </div>
          </div>
        ) : (
          <p className="rounded-card-lg border border-white/[.07] bg-hc-surface p-6 text-center text-hc-muted">{t("painel.pick_club")}</p>
        )}

        {/* PALPITE do próximo jogo (+ chance de vitória e últimos 5): faixa própria logo abaixo, para não esticar o hero */}
        {bannerName && <ProximoJogoExtras fx={fx} />}

        {/* SEUS CLUBES (coração + simpatias + vaga "Adicionar") */}
        <SeusClubes
          heartName={heartClubName}
          sympathies={sympathies}
          canAdd={canAddSympathy}
          selected={effectiveHeartName}
          onSelect={(name, apiId) => {
            // Master: usa a mesma consulta da busca de admin (o Início inteiro passa para o clube tocado)
            if (isMasterAdmin) return handlePickClub(name, apiId);
            setSympView(name === heartClubName ? null : { name, apiId });
            setFadeKey((k) => k + 1);
          }}
        />

        {/* 3 COLUNAS: rivais · notícias · tabela */}
        {bannerName && (
          <div className="grid grid-cols-1 gap-7 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,1fr)] lg:items-start">
            <RivaisCard clubName={bannerName} crest={team.crest || viewedLogo} refCode={effectiveProfile.codigo_indicacao} showNumbers={showNumbers} data={rivalsData} />
            <NewsFeedCards
              variant="hc"
              teamName={bannerName}
              clubMeta={viewedClubMeta}
              nickname={apelido}
              onSeeAll={() => navigate(`/noticias?clube=${encodeURIComponent(bannerName)}`)} // abre no time que está na tela (coração ou simpatia)
            />
            <TabelaCard
              clubName={bannerName}
              ready={team.loaded || !!fx.teamId}
              teamId={fx.teamId ?? team.apiId}
              opponent={opponent ? { name: opponent.name, teamId: opponent.id } : null}
              firstGameDate={upcoming?.date ?? null}
              firstGame={firstGame}
              rivals={rivalsData.rivals.map((r) => r.name)}
            />
          </div>
        )}

        {/* "Mais do seu clube" saiu (03/12): o palpite, a chance de vitória e os últimos 5 foram para DENTRO do cartão Próximo jogo;
            o mapa da torcida já é a aba Mapa de calor e a temporada está na Página do clube ("Perfil do clube"). Fica só o pedido
            de completar o perfil, que agora é o convite lá em cima (22/12/2026: nascimento, gênero, profissão e onde mora juntos). */}
      </main>

      {/* Painel flutuante de testes — exclusivo do Master Admin */}
      <MasterTestPanel />
    </div>
  );
};

export default Dashboard;

