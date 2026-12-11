/**
 * [CAMINHO/ARQUIVO]: src/components/dashboard/ClubBanner.tsx
 * [MÓDULO]: BRANDING & DASHBOARD NAVIGATION
 * [STATUS]: VERSÃO 40.0 (FIX: PRIVACIDADE TOTAL DE LINKS DE GESTÃO)
 * [DESCRIÇÃO]: 
 * - Trava de segurança aplicada ao botão VOTAÇÃO.
 * - Mantida estrutura de NavItem e Branding original.
 */

/* ═══════════════════════════════════════════════════════════
    MÓDULO: IMPORTS
   ═══════════════════════════════════════════════════════════ */
import { useEffect, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import { Flame, BarChart3, Crown, Users, MapPin, Trophy, ShieldAlert, Vote, FlaskConical, Sparkles, Handshake } from "lucide-react";
import { ClubLogo } from "@/components/ClubLogo";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { usePartnerStatus } from "@/hooks/usePartnerStatus";
/* ═══════════════════════════════════════════════════════════
    MÓDULO: INTERFACE DE PROPS
   ═══════════════════════════════════════════════════════════ */
interface ClubBannerProps {
  clubName: string;
  profileName?: string;
  profileCity?: string;
  profileState?: string;
  ambassadorLevel?: string | null;
  pageLabel?: string;
  showProfileInfo?: boolean;
  /** visual novo: só o menu de atalhos (Master / Parceiro); o banner do time agora é o TeamHeroBanner */
  navOnly?: boolean;
  clubData?: unknown;
  theme?: unknown;
}

/* ═══════════════════════════════════════════════════════════
    MÓDULO: UTILITÁRIOS
   ═══════════════════════════════════════════════════════════ */
const calculateLuminance = (hex: string): number => {
  if (!hex) return 1;
  const c = hex.replace("#", "");
  if (c.length !== 6) return 1;
  const r = parseInt(c.slice(0, 2), 16) / 255;
  const g = parseInt(c.slice(2, 4), 16) / 255;
  const b = parseInt(c.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/* ═══════════════════════════════════════════════════════════
    MÓDULO: COMPONENTE PRINCIPAL
   ═══════════════════════════════════════════════════════════ */
const ClubBanner = ({
  clubName,
  profileName = "",
  profileCity = "",
  profileState = "",
  ambassadorLevel = null,
  showProfileInfo = false,
  navOnly = false,
}: ClubBannerProps) => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useUser();
  const { t } = useTranslationApp();
  const { isPartner } = usePartnerStatus();

  const CHUMBO_PRIMARY = "#111111";
  const CHUMBO_SECONDARY = "#2a2a2a";

  const [theme, setTheme] = useState({
    cor_primaria: CHUMBO_PRIMARY,
    cor_secundaria: CHUMBO_SECONDARY,
    cor_terciaria: "",
    cor_quarta: "",
    escudo_url: "",
  });
  const [enriching, setEnriching] = useState(true);
  const [hasNewVotes, setHasNewVotes] = useState(false);

  const IS_MASTER = user?.email === "betoborelli9@gmail.com";
  const hasLevel = ambassadorLevel && ambassadorLevel.toUpperCase() !== "NONE";
  const canSeeAmbassador = hasLevel || IS_MASTER;
  const displayLevel = IS_MASTER ? "DIAMANTE" : ambassadorLevel || "BRONZE";

  /* ═══════════════════════════════════════════════════════════
      MÓDULO: SINAL DE NOVOS VOTOS (PULSO VERDE p/ MASTER ADMIN)
      - Conta votos criados após o último acesso ao painel /admin.
      - Marcador persistido em localStorage('master_admin_last_seen').
      - Limpa ao clicar em "Painel Master" (navegando para /admin).
     ═══════════════════════════════════════════════════════════ */
  useEffect(() => {
    if (!IS_MASTER) return;
    let cancelled = false;

    const check = async () => {
      const lastSeen =
        localStorage.getItem("master_admin_last_seen") ||
        new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString();
      // RLS bloqueia SELECT direto na tabela votos para o admin.
      // Usamos RPC SECURITY DEFINER restrita ao e-mail master.
      const { data, error } = await supabase.rpc("count_votes_since", { p_since: lastSeen });
      if (error) {
        console.warn("[ClubBanner] count_votes_since error:", error.message);
        return;
      }
      if (!cancelled) setHasNewVotes(Number(data ?? 0) > 0);
    };

    check();
    const id = setInterval(check, 30000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [IS_MASTER]);

  const handleOpenMasterPanel = () => {
    localStorage.setItem("master_admin_last_seen", new Date().toISOString());
    setHasNewVotes(false);
    navigate("/admin");
  };

  // "SELECIONE SEU CLUBE" (e vazio) é só um aviso na tela, nunca o nome de um clube: não busca cores, não pede
  // escudo à API e não mostra a mensagem "O manto está chegando!".
  const hasRealClub = !!clubName?.trim() && !/^\s*selecione\b/i.test(clubName);

  useEffect(() => {
    if (!clubName) return;
    if (!hasRealClub) {
      setEnriching(false);
      return;
    }
    let cancelled = false;
    const fetchTheme = async () => {
      // ilike pode trazer múltiplas linhas (ex.: "Vila Nova" + "Vila Nova Futebol Clube").
      // Priorizamos a linha com escudo_url + cor_primaria preenchidos.
      const { data: rows } = await supabase
        .from("clubes_cache")
        .select("cor_primaria, cor_secundaria, cor_terciaria, cor_quarta, escudo_url")
        .ilike("nome", clubName)
        .order("escudo_url", { ascending: false, nullsFirst: false })
        .order("cor_primaria", { ascending: false, nullsFirst: false })
        .limit(1);
      const data = rows?.[0] || null;

      if (cancelled) return;

      const primaria = data?.cor_primaria || "";
      const escudo = data?.escudo_url || "";
      const ready = !!primaria && !!escudo;

      if (ready) {
        setTheme({
          cor_primaria: primaria,
          cor_secundaria: data!.cor_secundaria || "#ffffff",
          cor_terciaria: data!.cor_terciaria || "",
          cor_quarta: (data as any).cor_quarta || "",
          escudo_url: escudo,
        });
        setEnriching(false);
      } else {
        setEnriching(true);
        try {
          await supabase.functions.invoke("enrich-club-colors", { body: { club_name: clubName } });
          const { data: rows2 } = await supabase
            .from("clubes_cache")
            .select("cor_primaria, cor_secundaria, cor_terciaria, cor_quarta, escudo_url")
            .ilike("nome", clubName)
            .order("escudo_url", { ascending: false, nullsFirst: false })
            .order("cor_primaria", { ascending: false, nullsFirst: false })
            .limit(1);
          const d2 = rows2?.[0] || null;
          if (!cancelled && d2?.cor_primaria) {
            setTheme({
              cor_primaria: d2.cor_primaria,
              cor_secundaria: d2.cor_secundaria || "#ffffff",
              cor_terciaria: d2.cor_terciaria || "",
              cor_quarta: (d2 as any).cor_quarta || "",
              escudo_url: d2.escudo_url || "",
            });
            setEnriching(false);
          }
        } catch { /* mantém chumbo */ }
      }
    };
    fetchTheme();
    return () => { cancelled = true; };
  }, [clubName, hasRealClub]);

  const buildFlagGradient = (): string => {
    const colors = [theme.cor_primaria, theme.cor_secundaria, theme.cor_terciaria, theme.cor_quarta].filter(Boolean);
    const sorted = [...colors].sort((a, b) => calculateLuminance(a) - calculateLuminance(b));
    if (sorted.length === 4) {
      return `linear-gradient(115deg, ${sorted[0]} 0%, ${sorted[0]} 34%, ${sorted[1]} 34%, ${sorted[1]} 38%, ${sorted[2]} 38%, ${sorted[2]} 42%, ${sorted[3]} 42%, ${sorted[3]} 46%, ${sorted[0]} 46%, ${sorted[0]} 100%)`;
    }
    if (sorted.length === 3) {
      return `linear-gradient(115deg, ${sorted[0]} 0%, ${sorted[0]} 34%, ${sorted[1]} 34%, ${sorted[1]} 38%, ${sorted[2]} 38%, ${sorted[2]} 42%, ${sorted[0]} 42%, ${sorted[0]} 46%, ${sorted[1]} 46%, ${sorted[1]} 100%)`;
    }
    const strong = sorted[0];
    const light = sorted[1] || "#ffffff";
    return `linear-gradient(115deg, ${strong} 0%, ${strong} 34%, ${light} 34%, ${light} 38%, ${strong} 38%, ${strong} 39%, ${light} 39%, ${light} 43%, ${strong} 43%, ${strong} 44%, ${light} 44%, ${light} 48%, ${strong} 48%, ${strong} 100%)`;
  };

  const isActive = (path: string) => location.pathname === path || location.pathname + location.hash === path;

  const NavItem = ({ icon: Icon, label, path, active, variant, onClick }: any) => (
    <button
      onClick={onClick ?? (() => navigate(path))}
      className={`flex items-center gap-2 px-4 py-2.5 rounded-xl transition-all duration-300 text-[10px] font-black uppercase italic ${
        variant === "success"
          ? "bg-green-600 text-white animate-pulse shadow-[0_0_15px_rgb(var(--cor-green-500)/0.6)]"
          : variant === "danger"
            ? "bg-red-600 text-white animate-pulse"
            : variant === "orange"
              ? "text-[#ff6200] border border-[#ff6200]/20 hover:bg-[#ff6200]/10"
              : active
                ? "bg-[#ff6200] text-white shadow-[0_0_15px_rgba(255,98,0,0.3)]"
                : "text-white/40 hover:text-white hover:bg-white/5"
      }`}
    >
      <Icon size={14} />
      <span className="hidden md:inline">{label}</span>
    </button>
  );

  const textOutlineStyle = {
    textShadow: "0 0 10px rgba(0,0,0,0.9), 0 0 20px rgba(0,0,0,0.5), 0 2px 4px rgba(0,0,0,0.8)",
  };

  return (
    <div className="w-full mx-auto">
      <style>{`
        @keyframes waveFlag {
          0%, 100% { background-position: 0% 50%; }
          50% { background-position: 100% 50%; }
        }
      `}</style>

      <div className="overflow-hidden rounded-[2.5rem] border border-[#1a1a1a] shadow-2xl flex flex-col">
        {!navOnly && (
        <section
          className="relative h-[180px] md:h-[180px] w-full flex items-center overflow-hidden"
          style={{
            background: buildFlagGradient(),
            backgroundSize: "200% 200%",
            animation: "waveFlag 30s ease-in-out infinite",
          }}
        >
          <div className="absolute inset-0 opacity-20 pointer-events-none mix-blend-overlay bg-[url('https://www.transparenttextures.com/patterns/carbon-fibre.png')]" />

          <div className="relative z-10 h-full w-full flex flex-row items-center justify-between px-6 md:px-16">
            <div className="flex items-center h-full shrink-0">
              <div className="w-[110px] h-[110px] md:w-[120px] md:h-[120px] rounded-full bg-white flex items-center justify-center shrink-0 shadow-xl border-4 border-white/10 transition-all duration-500">
                <ClubLogo
                  src={theme.escudo_url}
                  alt={clubName}
                  className="w-[90px] h-[90px] md:w-[115px] md:h-[115px] object-contain drop-shadow-md"
                />
              </div>

              {showProfileInfo && (
                <div className="hidden md:flex flex-col text-white ml-8 h-full justify-center">
                  <h2 className="text-3xl font-black italic uppercase tracking-tighter leading-none mb-2" style={textOutlineStyle}>
                    {profileName || t("club_banner.loading")}
                  </h2>
                  <div className="flex items-center gap-2 text-xs font-bold uppercase opacity-90 italic" style={textOutlineStyle}>
                    <MapPin size={12} className="text-white/70" />
                    <span>{profileCity}{profileState ? `, ${profileState}` : ""}</span>
                  </div>
                  {canSeeAmbassador && (
                    <div className="flex items-center gap-2 mt-2 text-xs font-black italic uppercase tracking-widest" style={textOutlineStyle}>
                      <Trophy size={14} className={IS_MASTER ? "text-cyan-400 animate-pulse" : "text-orange-500"} />
                      <span className={IS_MASTER ? "text-cyan-200" : "text-white"}>{t("club_banner.ambassador", { level: displayLevel })}</span>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col h-full items-end text-right py-4 md:py-6">
              {showProfileInfo && (
                <div className="flex-1 md:hidden flex flex-col justify-center items-end text-white">
                  <h2 className="text-xl font-black italic uppercase tracking-tighter leading-none mb-1" style={textOutlineStyle}>
                    {profileName || t("club_banner.loading")}
                  </h2>
                  <div className="flex items-center gap-1.5 text-[9px] font-bold uppercase opacity-90 italic" style={textOutlineStyle}>
                    <MapPin size={12} className="text-white/70" />
                    <span>{profileCity}{profileState ? `, ${profileState}` : ""}</span>
                  </div>
                  {canSeeAmbassador && (
                    <div className="flex items-center gap-1.5 mt-1 text-[9px] font-black text-white italic uppercase tracking-widest" style={textOutlineStyle}>
                      <Trophy size={12} className={IS_MASTER ? "text-cyan-400 animate-pulse" : "text-orange-500"} />
                      <span>{t("club_banner.ambassador", { level: ambassadorLevel || "BRONZE" })}</span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-col items-end justify-end text-white mt-auto">
                <span className="text-[8px] md:text-[9px] font-black uppercase italic opacity-70 tracking-[0.3em] mb-[-4px]" style={textOutlineStyle}>
                  {t("club_banner.heart_label")}
                </span>
                <h1 className="text-xl md:text-4xl font-black italic uppercase tracking-tighter leading-none" style={textOutlineStyle}>
                  {clubName}
                </h1>
              </div>
            </div>
          </div>
        </section>
        )}

        <nav className="flex items-center justify-center gap-1.5 bg-[#1a1a1a] px-4 py-3.5 overflow-x-auto no-scrollbar">
          <NavItem icon={Flame} label={t("club_banner.nav.heatmap")} path="/mapa-calor" active={isActive("/mapa-calor")} />
          <NavItem icon={BarChart3} label={t("club_banner.nav.ranking")} path="/ranking" active={isActive("/ranking")} />
          <NavItem icon={Users} label={t("club_banner.nav.ambassadors")} path="/embaixadores" active={isActive("/embaixadores")} />
          {isPartner && <NavItem icon={Handshake} label={t("club_banner.nav.partner")} path="/parceiro" active={isActive("/parceiro")} />}
          <div className="w-[1px] h-6 bg-white/10 mx-2 hidden md:block" />
          
          {/* ═══════════════════════════════════════════════════════════
              MÓDULO DE SEGURANÇA: LINKS EXCLUSIVOS MASTER ADMIN
             ═══════════════════════════════════════════════════════════ */}
          {IS_MASTER && (
            <span className="cores-admin contents">
              <NavItem icon={Vote} label={t("club_banner.nav.voting")} path="/entrar?sim=1" variant="orange" />
              <NavItem icon={FlaskConical} label={t("club_banner.nav.test_club")} path="/admin/votos-ficticios" variant="orange" />
              <NavItem
                icon={ShieldAlert}
                label={t("club_banner.nav.master_panel")}
                path="/admin"
                variant={hasNewVotes ? "success" : "danger"}
                onClick={handleOpenMasterPanel}
              />
            </span>
          )}
        </nav>

        {enriching && hasRealClub && (
          <div className="px-5 py-3 bg-gradient-to-r from-[#ff6200]/10 via-[#ff6200]/5 to-transparent border-t border-[#ff6200]/20">
            <div className="flex items-start gap-3">
              <div className="mt-0.5 shrink-0">
                <Sparkles size={16} className="text-[#ff6200] animate-pulse" />
              </div>
              <p className="text-[12px] md:text-[13px] italic font-semibold text-white/85 leading-snug" style={{ fontFamily: "Verdana, sans-serif" }}>
                {t("club_banner.enriching", { club: clubName })}
              </p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default ClubBanner;

/**
 * [RODAPÉ TÉCNICO]
 * ARQUIVO: src/components/dashboard/ClubBanner.tsx
 * VERSÃO: 40.0
 * - Corrigido: Botão 'VOTAÇÃO' agora está dentro da trava IS_MASTER.
 * - Segurança: Links de gestão 100% ocultos para torcedores comuns.
 */