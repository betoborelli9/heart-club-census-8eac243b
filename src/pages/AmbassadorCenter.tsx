/**
 * AmbassadorCenter.tsx — EMBAIXADOR (mockup aprovado, tela 09). "Embaixadores" e "Painel do embaixador" são uma página só.
 * Ordem: título → seu nível (Recruta/Bronze/Prata/Ouro, de src/lib/badges.ts) → 3 números → convide torcedores (link, mensagem
 * pronta, WhatsApp, Telegram, Stories, mais opções) → avisos no WhatsApp (opcional, com "Agora não") → ranking de embaixadores do
 * time → atividade → "Tem um negócio?". No computador: 2 colunas.
 * Regra que não muda: o embaixador de cada time é quem tem mais INDICADOS (só conta voto confirmado; cada amigo conta uma vez, para
 * o embaixador do primeiro link usado). Quem passar, assume o posto. Prêmios só virtuais (selo e mensagem): nada de prêmio real.
 * O nível usa a MESMA conta da disputa (indicados com voto confirmado), para não divergir entre telas (bug #12).
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Check, ChevronDown, ChevronRight, Copy, Crown, Instagram, Loader2, Medal, Send, Share2, Trophy } from "lucide-react";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { TeamStripes } from "@/components/TeamHeroBanner";
import { crestPlateBg } from "@/lib/team-palette";
import { ClubLogo } from "@/components/ClubLogo";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import { WhatsAppIcon } from "@/components/BrandIcons";
import FanaticCities from "@/components/ambassador/FanaticCities";
import { ordinalPt } from "@/lib/vote-visibility";
import { ambassadorLevel } from "@/lib/badges";
import { clubDisplayName } from "@/lib/display-names";
import { logShare } from "@/lib/share-log";
import { useFeatureFlag } from "@/lib/feature-flags";
import { getCountryDials, COUNTRY_DIALS, type CountryDial } from "@/data/country-dials";
import { formatPhoneByCountry, isValidPhoneByCountry } from "@/lib/phone";
import { buildStoryImage } from "@/lib/story-image";
import { cn } from "@/lib/utils";
import { isMasterEmail } from "@/lib/master";
import { useInviteMessage } from "@/hooks/useInviteMessage";
import InviteKindPicker from "@/components/InviteKindPicker";

type Standing = { pos: number; nome: string; cidade: string | null; indicados: number; is_me: boolean };
type Disputa = { top: Standing[]; me: { pos: number; indicados: number } | null; leader_n: number; leader_days: number | null };
type Referral = { indicado_id: string; nome: string | null; voto_created_at: string | null };

const MEDALS = ["🥇", "🥈", "🥉"];
const WA_LATER_KEY = "hc_wa_alerts_later";
/**
 * Cartão "Avisos no WhatsApp" (mockup tela 09): DESLIGADO até o dono decidir. Na versão dele o Embaixador abre direto, sem pedir
 * telefone; o cartão voltaria a coletar o WhatsApp. Para ligar: true (continua dependendo da chave "Censo do Embaixador" do Admin).
 */
export const WA_ALERTS_APPROVED = false;

/** "há 2 h", "há 3 dias" */
export function timeAgoPt(iso: string | null | undefined, now: number = Date.now()): string {
  if (!iso) return "";
  const ms = now - new Date(iso).getTime();
  if (!Number.isFinite(ms) || ms < 0) return "agora";
  const min = Math.floor(ms / 60000);
  if (min < 1) return "agora";
  if (min < 60) return `há ${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return `há ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? "há 1 dia" : `há ${d} dias`;
}

/** "Carlos Mendes" → "Carlos M." */
export function shortName(full: string | null | undefined): string {
  const parts = (full || "").trim().split(/\s+/).filter(Boolean);
  if (!parts.length) return "Torcedor";
  const first = parts[0].charAt(0).toUpperCase() + parts[0].slice(1).toLowerCase();
  return parts[1] ? `${first} ${parts[1].charAt(0).toUpperCase()}.` : first;
}

export default function AmbassadorCenter() {
  const navigate = useNavigate();
  const { t, language } = useTranslationApp() as any;
  const { user, profile, isLoading, updateProfile, refreshProfile } = useUser() as any;
  const viewed = useViewedClubOptional();
  const heartName = viewed?.heartClubName ?? null;
  const team = useTeamPalette(heartName);
  const waFlag = useFeatureFlag("form_embaixador");

  const [loading, setLoading] = useState(true);
  const [disputa, setDisputa] = useState<Disputa | null>(null);
  const [allRefs, setAllRefs] = useState<Referral[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const [storyBusy, setStoryBusy] = useState(false);

  // avisos no WhatsApp (opcional; mesmo campo "telefone" do perfil que a página antiga usava)
  const countryDials = useMemo(() => getCountryDials(language), [language]);
  const [waCountry, setWaCountry] = useState<CountryDial>(() => COUNTRY_DIALS.find((c) => c.code === (profile?.pais || "BR")) ?? COUNTRY_DIALS[0]);
  const [waPhone, setWaPhone] = useState("");
  const [waBusy, setWaBusy] = useState(false);
  const [waLater, setWaLater] = useState(() => {
    try {
      return sessionStorage.getItem(WA_LATER_KEY) === "1";
    } catch {
      return false;
    }
  });

  const myCode = profile?.codigo_indicacao ?? null;
  const inviteUrl = useMemo(() => `https://heartclubapp.com/convite?ref=${encodeURIComponent(myCode ?? user?.id ?? "")}`, [myCode, user?.id]);
  const clubShown = clubDisplayName(heartName || "") || "Heart Club";
  const apelido = team.nickname || clubShown;
  // Convite: neutro por padrão (sem clube); "mesmo time" só se o torcedor escolher. Link sempre em linha própria, embaixo.
  const { kind: inviteKind, setKind: setInviteKind, hasClub: inviteHasClub, text: inviteBody } = useInviteMessage(heartName);
  const inviteMsg = `${inviteBody}\n\n${inviteUrl}`;

  useEffect(() => {
    if (isLoading) return;
    if (!user) {
      navigate("/login");
      return;
    }
    let off = false;
    (async () => {
      try {
        const [d, r] = await Promise.all([
          heartName ? (supabase as any).rpc("embaixadores_do_time", { p_club: heartName, p_limit: 5 }) : Promise.resolve({ data: null }),
          (supabase as any).rpc("get_my_ambassador_referrals"),
        ]);
        if (off) return;
        if (d?.data && typeof d.data === "object") setDisputa(d.data as Disputa);
        const rows = Array.isArray(r?.data) ? (r.data as any[]) : [];
        // um amigo por linha (a mesma pessoa pode ter vindo por mais de um link meu)
        const seen = new Set<string>();
        setAllRefs(
          rows
            .filter((x) => x.indicado_id && !seen.has(String(x.indicado_id)) && seen.add(String(x.indicado_id)))
            .map((x) => ({ indicado_id: String(x.indicado_id), nome: x.nome ?? null, voto_created_at: x.voto_created_at ?? null })),
        );
      } catch {
        /* sem dados: a página mostra o convite mesmo assim */
      } finally {
        if (!off) setLoading(false);
      }
    })();
    return () => {
      off = true;
    };
  }, [user, isLoading, heartName, navigate]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      logShare("copy", "embaixador");
      toast.success(t("ambassador_center.link_copied"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("feedback.error.copy_failed"));
    }
  };

  // "Mais opções": o menu de compartilhar do aparelho; sem ele, o modal que já existia (WhatsApp, Telegram, E-mail, copiar)
  const shareMore = async () => {
    if (typeof navigator !== "undefined" && (navigator as any).share && window.matchMedia?.("(pointer: coarse)").matches) {
      try {
        await (navigator as any).share({ title: "Heart Club", text: inviteBody, url: inviteUrl });
        logShare("native", "embaixador");
        return;
      } catch {
        /* cancelou: não faz nada */
        return;
      }
    }
    setShareOpen(true);
  };

  // Stories: imagem na cor do time com as 3 listras e o link; no celular vai pelo menu de compartilhar, no computador é baixada
  const shareStory = async () => {
    if (storyBusy) return;
    setStoryBusy(true);
    try {
      const blob = await buildStoryImage({
        palette: team.palette,
        club: clubShown,
        headline: t("ambassador_page.story_headline"),
        cta: t("ambassador_page.story_cta"),
        link: inviteUrl,
      });
      if (!blob) throw new Error("no image");
      const file = new File([blob], "heart-club-stories.png", { type: "image/png" });
      const nav = navigator as any;
      if (nav.canShare?.({ files: [file] })) {
        try {
          await nav.share({ files: [file], text: inviteMsg });
          logShare("instagram", "embaixador");
        } catch {
          /* cancelou */
        }
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = "heart-club-stories.png";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
      logShare("instagram", "embaixador");
      toast.success(t("ambassador_page.stories_ready"));
    } catch {
      toast.error(t("ambassador_page.wa_error"));
    } finally {
      setStoryBusy(false);
    }
  };

  const saveWhatsApp = async () => {
    if (!isValidPhoneByCountry(waPhone, waCountry)) {
      toast.error(t("ambassadors.whatsapp_invalid_desc", { country: waCountry.name }));
      return;
    }
    setWaBusy(true);
    try {
      await updateProfile({ telefone: `${waCountry.dial}${waPhone.replace(/\D/g, "")}` });
      await refreshProfile?.();
      toast.success(t("ambassador_page.wa_saved"));
    } catch {
      toast.error(t("ambassador_page.wa_error"));
    } finally {
      setWaBusy(false);
    }
  };

  const waLaterClick = () => {
    setWaLater(true);
    try {
      sessionStorage.setItem(WA_LATER_KEY, "1");
    } catch {
      /* sem storage: some só agora */
    }
  };

  if (isLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg" data-testid="ambassador-loading">
        <Loader2 className="h-8 w-8 animate-spin text-hc-orange" />
      </div>
    );
  }

  // ── números ───────────────────────────────────────────────
  const invited = allRefs.length;
  const votedRefs = allRefs.filter((r) => r.voto_created_at);
  // votos confirmados = a conta oficial da disputa (só voto aprovado, amigo conta para o 1º link); sem disputa, os votos da lista
  const confirmed = disputa ? disputa.me?.indicados ?? 0 : votedRefs.length;
  const rate = invited > 0 ? Math.min(100, Math.round((confirmed / invited) * 100)) : 0;
  const level = ambassadorLevel(confirmed);
  const recent = [...votedRefs].sort((a, b) => new Date(b.voto_created_at!).getTime() - new Date(a.voto_created_at!).getTime()).slice(0, 8);

  const leader = disputa?.top?.[0] ?? null;
  const me = disputa?.me ?? null;
  const leaderN = disputa?.leader_n ?? 0;
  const iAmLeader = !!leader?.is_me;
  const missing = iAmLeader ? 0 : Math.max(1, leaderN - (me?.indicados ?? 0) + 1);
  const leaderDays = disputa?.leader_days;

  const showWa = WA_ALERTS_APPROVED && waFlag.enabled && !profile?.telefone && !waLater;

  const card = "rounded-card-lg border border-white/[.07] bg-hc-surface p-[22px]";
  const h2 = "font-display text-[22px] font-bold uppercase leading-tight";
  const shareBtn = "hc-press flex h-[52px] min-w-0 items-center justify-center gap-2 rounded-field px-2 text-[15px] font-semibold";

  return (
    <div className="min-h-screen overflow-x-hidden bg-hc-bg pb-28 text-hc-text lg:pb-16" data-testid="ambassador-page">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        <h1 className="font-display text-[44px] font-extrabold uppercase leading-[.9] lg:text-[64px]">{t("ambassador_page.title")}</h1>
        <p className="mt-2 text-[17px] text-hc-muted lg:text-[16px]">{t("ambassador_page.subtitle", { club: clubShown })}</p>

        <div className="mt-6 grid grid-cols-1 items-start gap-4 lg:grid-cols-[1.2fr_1fr] lg:gap-5">
          {/* ── COLUNA 1: nível, números, convite ── */}
          <section className="flex min-w-0 flex-col gap-4">
            {/* SEU NÍVEL */}
            <div className={card} data-testid="ambassador-level">
              <div className="flex items-center gap-4">
                <span className="grid h-[60px] w-[60px] flex-none place-items-center rounded-full bg-hc-surface-3 text-hc-muted">
                  <Medal className="h-8 w-8" strokeWidth={1.6} aria-hidden />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold uppercase tracking-[.06em] text-hc-muted">{t("ambassador_page.your_level")}</p>
                  <p className="font-display text-[40px] font-extrabold uppercase leading-[.95]" data-testid="level-name">{level.current.label}</p>
                </div>
              </div>
              <div className="mt-5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                <span className="text-[14px] font-semibold min-[400px]:text-[15px]" data-testid="level-count">
                  {level.next ? t("ambassador_page.of_referrals", { count: confirmed, total: level.next.min }) : t("ambassador_page.top_level")}
                </span>
                {level.next && (
                  <span className="text-[13px] font-semibold text-hc-orange-text min-[400px]:text-[14px]" data-testid="level-missing">
                    {t("ambassador_page.to_next", { count: level.toNext, level: level.next.label })}
                  </span>
                )}
              </div>
              <div className="mt-2 h-2.5 overflow-hidden rounded-full bg-hc-surface-3" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(level.progress)}>
                <div className="hc-bar hc-in h-full rounded-full bg-hc-orange" style={{ width: `${Math.max(3, level.progress)}%` }} />
              </div>
              <ol className="mt-[18px] grid grid-cols-4 gap-2" data-testid="level-track">
                {level.track.map((s) => {
                  const isNow = s.key === level.current.key;
                  const done = confirmed >= s.min;
                  return (
                    <li key={s.key} className="min-w-0 text-center" aria-current={isNow ? "step" : undefined}>
                      <div className={cn("h-1.5 rounded-full", done ? "bg-hc-orange" : "bg-hc-surface-4")} />
                      <p className={cn("mt-2 truncate text-[13px]", isNow ? "font-bold text-hc-text" : "font-semibold text-hc-muted")}>{s.label}</p>
                      <p className="text-[12px] text-hc-faint">{isNow ? t("ambassador_page.now") : s.min}</p>
                    </li>
                  );
                })}
              </ol>
            </div>

            {/* 3 NÚMEROS */}
            <div className="grid grid-cols-3 gap-2.5" data-testid="ambassador-stats">
              {[
                { v: String(invited), l: t("ambassador_page.stat_invited"), id: "stat-invited" },
                { v: String(confirmed), l: t("ambassador_page.stat_confirmed"), id: "stat-confirmed" },
                { v: `${rate}%`, l: t("ambassador_page.stat_rate"), id: "stat-rate" },
              ].map((s) => (
                <div key={s.id} className="min-w-0 rounded-tile border border-white/[.07] bg-hc-surface p-3.5" data-testid={s.id}>
                  <p className="font-display text-[30px] font-extrabold leading-none tabular-nums">{s.v}</p>
                  <p className="mt-1 text-[13px] leading-[1.3] text-hc-muted">{s.l}</p>
                </div>
              ))}
            </div>

            {/* CONVIDE TORCEDORES */}
            <div className={card} data-testid="invite-card">
              <h2 className={h2}>{t("ambassador_page.invite_title")}</h2>
              <p className="mt-1 text-[14px] text-hc-muted">{t("ambassador_page.invite_sub")}</p>
              <label htmlFor="amb-link" className="mb-2 mt-4 block text-[14px] font-semibold text-hc-text-2">
                {t("ambassador_page.link_label")}
              </label>
              <div className="flex gap-2">
                <input
                  id="amb-link"
                  readOnly
                  value={inviteUrl}
                  onFocus={(e) => e.currentTarget.select()}
                  className="h-[52px] min-w-0 flex-1 truncate rounded-field border border-white/[.12] bg-hc-bg px-4 text-[14px] text-hc-text-2 outline-none focus:border-hc-orange"
                  aria-label={t("ambassador_page.your_link")}
                />
                <button type="button" onClick={copyLink} className="hc-press flex h-[52px] flex-none items-center gap-1.5 rounded-field bg-hc-orange px-4 text-[15px] font-bold text-hc-bg" data-testid="copy-link">
                  {copied ? <Check className="h-[18px] w-[18px]" aria-hidden /> : <Copy className="h-[18px] w-[18px]" aria-hidden />} {t("ambassador_page.copy")}
                </button>
              </div>
              {inviteHasClub && <InviteKindPicker kind={inviteKind} onChange={setInviteKind} className="mt-3.5" />}
              <p className="mt-3.5 whitespace-pre-line rounded-field bg-hc-surface-2 px-4 py-3.5 text-[14px] leading-[1.5] text-hc-text-2 [overflow-wrap:anywhere]" data-testid="invite-msg">
                “{inviteMsg}”
              </p>
              <div className="mt-3.5 grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1fr_52px]" data-testid="share-buttons">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(inviteMsg)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => logShare("whatsapp", "embaixador")}
                  className={cn(shareBtn, "bg-hc-whatsapp text-white")}
                  data-testid="share-whatsapp"
                >
                  <WhatsAppIcon className="h-[18px] w-[18px] flex-none" /> <span className="truncate">WhatsApp</span>
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(inviteBody)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => logShare("telegram", "embaixador")}
                  className={cn(shareBtn, "bg-hc-telegram text-white")}
                  data-testid="share-telegram"
                >
                  <Send className="h-[18px] w-[18px] flex-none" aria-hidden /> <span className="truncate">Telegram</span>
                </a>
                <button type="button" onClick={shareStory} className={cn(shareBtn, "hc-brand-instagram")} data-testid="share-stories" aria-busy={storyBusy}>
                  {storyBusy ? <Loader2 className="h-[18px] w-[18px] flex-none animate-spin" aria-hidden /> : <Instagram className="h-[18px] w-[18px] flex-none" aria-hidden />}{" "}
                  <span className="truncate">{t("ambassador_page.stories")}</span>
                </button>
                <button type="button" onClick={shareMore} className={cn(shareBtn, "bg-hc-surface-3 text-hc-text sm:px-0")} aria-label={t("ambassador_page.more")} title={t("ambassador_page.more")} data-testid="open-share">
                  <Share2 className="h-[18px] w-[18px] flex-none" aria-hidden /> <span className="truncate sm:hidden">{t("ambassador_page.more")}</span>
                </button>
              </div>
            </div>
            <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={myCode ?? user?.id} />
          </section>

          {/* ── COLUNA 2: WhatsApp, ranking, atividade ── */}
          <aside className="flex min-w-0 flex-col gap-4">
            {showWa && (
              <div className="rounded-card-lg border border-hc-success/30 bg-hc-success-bg p-[22px]" data-testid="wa-alerts">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-success text-hc-bg">
                    <WhatsAppIcon className="h-5 w-5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[16px] font-bold">{t("ambassador_page.wa_title")}</p>
                    <p className="text-[14px] text-hc-success-text">{t("ambassador_page.wa_sub")}</p>
                  </div>
                </div>
                <label htmlFor="amb-wa" className="mb-2 mt-4 block text-[14px] font-semibold text-hc-text-2">
                  {t("ambassador_page.wa_label")}
                </label>
                <div className="flex gap-2">
                  {/* o select fica invisível por cima: aparece só "BR +55 ⌄" (nunca cortado), e a lista abre a nativa do aparelho */}
                  <div className="relative flex h-[52px] flex-none items-center gap-1 rounded-field border border-white/[.12] bg-hc-bg px-2.5 text-[15px] sm:gap-1.5 sm:px-3 focus-within:border-hc-success">
                    <span className="whitespace-nowrap">
                      {waCountry.code} {waCountry.dial}
                    </span>
                    <ChevronDown className="h-4 w-4 flex-none text-hc-muted" aria-hidden />
                    <select
                      value={waCountry.code}
                      onChange={(e) => {
                        const c = countryDials.find((x: CountryDial) => x.code === e.target.value);
                        if (c) {
                          setWaCountry(c);
                          setWaPhone("");
                        }
                      }}
                      aria-label={t("ambassador_page.wa_country")}
                      className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                      data-testid="wa-country"
                    >
                      {countryDials.map((c: CountryDial) => (
                        <option key={c.code} value={c.code}>
                          {c.flag} {c.name} ({c.dial})
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    id="amb-wa"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel-national"
                    placeholder={waCountry.code === "BR" ? "(00) 00000-0000" : ""}
                    value={waPhone}
                    onChange={(e) => setWaPhone(formatPhoneByCountry(e.target.value, waCountry))}
                    className="h-[52px] min-w-0 flex-1 rounded-field border border-white/[.12] bg-hc-bg px-3 text-[16px] outline-none placeholder:text-hc-off sm:px-4 focus:border-hc-success"
                    data-testid="wa-phone"
                  />
                </div>
                <div className="mt-3.5 flex gap-2.5">
                  <button
                    type="button"
                    onClick={saveWhatsApp}
                    disabled={waBusy}
                    className="hc-press flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-hc-success text-[16px] font-bold text-hc-bg disabled:opacity-60"
                    data-testid="wa-activate"
                  >
                    {waBusy && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
                    {t("ambassador_page.wa_activate")}
                  </button>
                  <button type="button" onClick={waLaterClick} className="hc-press h-12 rounded-full px-[18px] text-[16px] font-semibold text-hc-text-2" data-testid="wa-later">
                    {t("ambassador_page.wa_later")}
                  </button>
                </div>
                <p className="mt-3 text-[13px] text-hc-muted">{t("ambassador_page.wa_note")}</p>
              </div>
            )}

            {/* RANKING DE EMBAIXADORES (disputa pelo posto de Embaixador do time) */}
            <div className={card} data-testid="disputa">
              <h2 className={h2}>{t("ambassador_page.ranking_title")}</h2>
              <p className="mt-1 text-[14px] text-hc-muted">{t("ambassador_page.ranking_sub", { club: apelido })}</p>

              {/* o posto: banner do time (3 listras) com quem é o embaixador agora */}
              <div
                className="relative mt-4 overflow-hidden rounded-tile p-4"
                style={{ backgroundColor: team.palette.primary, color: team.palette.onPrimary }}
                data-testid="team-hero-banner"
              >
                <TeamStripes palette={team.palette} testId="team-hero-stripes" className="h-full w-[46%]" />
                <div className="relative z-10 flex items-center gap-3 pr-[12%] sm:pr-[22%]">
                  <span className="grid h-12 w-12 flex-none place-items-center rounded-full shadow-crest" style={{ background: crestPlateBg(team.palette) }}>
                    <ClubLogo src={team.crest ?? undefined} alt={clubShown} clubName={heartName || ""} size="sm" className="!h-[72%] !w-[72%] object-contain" />
                  </span>
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 whitespace-nowrap text-[11px] font-bold uppercase leading-none tracking-[.04em] opacity-90 sm:text-[12px] sm:tracking-[.06em]">
                      <Crown className="h-3.5 w-3.5 flex-none" aria-hidden /> <span className="min-w-0 truncate">{t("ambassador_page.ambassador_of", { club: apelido })}</span>
                    </p>
                    <p className="mt-1.5 truncate font-display text-[26px] font-extrabold uppercase leading-none" data-testid="team-hero-title">
                      {leader ? leader.nome : t("ambassador_page.vacant")}
                    </p>
                    <p className="mt-1 line-clamp-2 text-[13px] leading-snug opacity-90" data-testid="leader-sub">
                      {leader
                        ? [
                            leader.cidade,
                            `${leader.indicados} ${t("ambassador_page.referred")}`,
                            leaderDays == null ? null : leaderDays === 0 ? t("ambassador_page.leader_today") : t("ambassador_page.leader_days", { count: leaderDays }),
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        : t("ambassador_page.vacant_sub")}
                    </p>
                  </div>
                </div>
              </div>

              {(disputa?.top?.length ?? 0) === 0 ? (
                <div className="px-2 pb-2 pt-7 text-center" data-testid="contest-empty">
                  <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-hc-surface-2 text-hc-orange">
                    <Trophy className="h-6 w-6" aria-hidden />
                  </span>
                  <p className="mt-3 text-[16px] font-bold">{t("ambassador_page.ranking_empty_title", { club: apelido })}</p>
                  <p className="mt-1 text-[14px] text-hc-muted">{t("ambassador_page.ranking_empty_sub")}</p>
                </div>
              ) : (
                <ol className="mt-3 space-y-1.5">
                  {disputa!.top.map((s) => (
                    <li
                      key={s.pos}
                      className={cn("flex items-center gap-3 rounded-row px-3 py-2.5", s.is_me && "border border-hc-orange bg-hc-orange-bg")}
                      data-testid={s.is_me ? "contest-me" : "contest-row"}
                    >
                      <span className="grid w-8 flex-none place-items-center text-[20px] leading-none">{MEDALS[s.pos - 1] ?? <span className="text-[15px] font-bold text-hc-muted">{ordinalPt(s.pos)}</span>}</span>
                      <div className="min-w-0 flex-1">
                        <p className={cn("truncate text-[15px] leading-tight", s.is_me ? "font-bold" : "font-semibold")}>
                          {s.nome}
                          {s.is_me && <span className="font-semibold text-hc-orange-text"> · {t("ambassador_page.you")}</span>}
                        </p>
                        <p className="truncate text-[13px] leading-tight text-hc-muted" data-testid="contest-club">{[clubShown, s.cidade].filter(Boolean).join(" · ")}</p>
                      </div>
                      <p className="flex-none font-display text-[22px] font-extrabold leading-none tabular-nums">{s.indicados}</p>
                    </li>
                  ))}
                </ol>
              )}

              {/* sua posição na disputa (o dono do app não concorre) */}
              {!isMasterEmail(user?.email) && (
              <div className="mt-4 flex items-center gap-3 rounded-row bg-hc-surface-2 px-4 py-3" data-testid="my-standing">
                {me ? (
                  <p className="w-12 flex-none font-display text-[28px] font-extrabold leading-none">{ordinalPt(me.pos)}</p>
                ) : (
                  <span className="grid h-9 w-9 flex-none place-items-center rounded-full bg-hc-orange-bg text-hc-orange" aria-hidden>
                    <Crown className="h-[18px] w-[18px]" />
                  </span>
                )}
                <p className="min-w-0 flex-1 text-[14px] leading-snug text-hc-text-2" data-testid="standing-msg">
                  {iAmLeader ? `🎉 ${t("ambassador_page.you_are_ambassador", { club: apelido })}` : t("ambassador_page.missing", { count: missing, club: apelido })}
                </p>
              </div>
              )}
            </div>

            {/* ATIVIDADE */}
            <div className={card} data-testid="latest-referrals">
              <h2 className={h2}>{t("ambassador_page.activity_title")}</h2>
              {recent.length === 0 ? (
                <p className="mt-2 text-[14px] text-hc-muted">{t("ambassador_page.latest_empty")}</p>
              ) : (
                <ul className="mt-3 divide-y divide-white/[.06]">
                  {recent.map((r) => (
                    <li key={r.indicado_id} className="flex items-center justify-between gap-3 py-2.5 text-[15px]" data-testid="referral-row">
                      <span className="flex min-w-0 items-center gap-2.5">
                        <span className="grid h-7 w-7 flex-none place-items-center rounded-full bg-hc-success/15 text-hc-success">
                          <Check className="h-4 w-4" aria-hidden />
                        </span>
                        <span className="truncate">{t("ambassador_page.voted_by_link", { name: shortName(r.nome) })}</span>
                      </span>
                      <span className="flex-none text-[13px] text-hc-faint">{timeAgoPt(r.voto_created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <Link to="/parceiro" className="hc-press flex items-center gap-3 rounded-tile border border-dashed border-hc-dashed px-[18px] py-4 text-hc-text-2 transition-colors hover:border-hc-faint" data-testid="partner-link">
              <span className="flex-1 text-[14px]">
                <strong className="text-hc-text">{t("ambassador_page.partner_strong")}</strong> {t("ambassador_page.partner_rest", { club: apelido })}
              </span>
              <ChevronRight className="h-5 w-5 flex-none" aria-hidden />
            </Link>
          </aside>
        </div>

        {/* Cidades mais fanáticas (público) */}
        <div className="mt-4 lg:mt-5">
          <FanaticCities limit={12} />
        </div>
      </main>
    </div>
  );
}
