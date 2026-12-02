/**
 * AmbassadorCenter.tsx — EMBAIXADOR (visual novo). "Embaixadores" e "Painel do embaixador" viraram uma página só.
 * O embaixador de cada time é quem tem mais INDICADOS (só conta voto confirmado; cada amigo conta uma vez, para o embaixador do
 * primeiro link usado). Se alguém passar, perde o posto. Prêmios por enquanto só virtuais (selo de Embaixador e mensagem de
 * parabéns ao assumir o posto): nada de prêmio real.
 * De cima para baixo: banner do embaixador do time → sua posição na disputa → convide a tropa → disputa pelo posto (top 5) →
 * suas últimas indicações.
 */
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Check, Copy, Crown, Loader2, Mail, Megaphone, MessageCircle, Send, Share2 } from "lucide-react";
import { toast } from "sonner";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { TeamHeroBanner } from "@/components/TeamHeroBanner";
import { PageHeader } from "@/components/PageHeader";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import FanaticCities from "@/components/ambassador/FanaticCities";
import { ordinalPt } from "@/lib/vote-visibility";

type Standing = { pos: number; nome: string; cidade: string | null; indicados: number; is_me: boolean };
type Disputa = { top: Standing[]; me: { pos: number; indicados: number } | null; leader_n: number; leader_days: number | null };
type Referral = { indicado_id: string; nome: string | null; voto_created_at: string | null };

const MEDALS = ["🥇", "🥈", "🥉"];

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
  const { t } = useTranslationApp();
  const { user, profile, isLoading } = useUser();
  const viewed = useViewedClubOptional();
  const heartName = viewed?.heartClubName ?? null;
  const team = useTeamPalette(heartName);

  const [loading, setLoading] = useState(true);
  const [disputa, setDisputa] = useState<Disputa | null>(null);
  const [referrals, setReferrals] = useState<Referral[]>([]);
  const [shareOpen, setShareOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  const myCode = profile?.codigo_indicacao ?? null;
  const shareBody = t("components.share_tropa.invite_text");
  const inviteUrl = useMemo(() => `https://heartclubapp.com/convite?ref=${encodeURIComponent(myCode ?? user?.id ?? "")}`, [myCode, user?.id]);
  const shareText = `${shareBody}

${inviteUrl}`;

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
        setReferrals(
          rows
            .filter((x) => x.voto_created_at) // só indicado com voto confirmado
            .sort((a, b) => new Date(b.voto_created_at).getTime() - new Date(a.voto_created_at).getTime())
            .slice(0, 8)
            .map((x) => ({ indicado_id: String(x.indicado_id), nome: x.nome ?? null, voto_created_at: x.voto_created_at })),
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
      toast.success(t("ambassador_center.link_copied"));
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error(t("feedback.error.copy_failed"));
    }
  };

  if (isLoading || loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-black">
        <Loader2 className="h-10 w-10 animate-spin text-primary" />
      </div>
    );
  }

  const apelido = team.nickname || heartName || "";
  const leader = disputa?.top?.[0] ?? null;
  const me = disputa?.me ?? null;
  const leaderN = disputa?.leader_n ?? 0;
  const iAmLeader = !!leader?.is_me;
  const missing = iAmLeader ? 0 : Math.max(1, leaderN - (me?.indicados ?? 0) + 1);
  const progress = leaderN > 0 ? Math.min(100, Math.round(((me?.indicados ?? 0) / leaderN) * 100)) : 0;

  return (
    <div className="min-h-screen bg-black pb-28 text-white" data-testid="ambassador-page">
      <PageHeader palette={team.palette} userId={user?.id} />

      <main className="mx-auto max-w-3xl space-y-5 px-4 pt-5">
        {/* 1) BANNER: o embaixador do time (quem tem mais indicados) */}
        <TeamHeroBanner
          palette={team.palette}
          clubName={heartName || ""}
          crest={team.crest}
          tag={<>👑 {t("ambassador_page.ambassador_of", { club: apelido })}</>}
          title={leader ? leader.nome : t("ambassador_page.vacant")}
          subtitle={leader ? leader.cidade || undefined : t("ambassador_page.vacant_sub")}
          stats={
            leader
              ? [
                  ...(disputa?.leader_days != null ? [{ label: t("ambassador_page.in_post"), value: disputa.leader_days === 0 ? t("ambassador_page.today") : `${disputa.leader_days} ${disputa.leader_days === 1 ? t("ambassador_page.day") : t("ambassador_page.days")}` }] : []),
                  { label: t("ambassador_page.referred"), value: String(leader.indicados) },
                ]
              : []
          }
        />

        {/* 2) SUA POSIÇÃO NA DISPUTA */}
        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-4" data-testid="my-standing">
          <p className="text-[11px] font-bold uppercase tracking-widest text-white/55">{t("ambassador_page.your_position")}</p>
          <div className="mt-2 flex items-end justify-between">
            <p className="text-4xl font-black leading-none">{me ? ordinalPt(me.pos) : "–"}</p>
            <p className="text-base text-white/70">{t("ambassador_page.you_referred", { count: me?.indicados ?? 0 })}</p>
          </div>
          <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${progress}%`, backgroundColor: team.palette.accent }} />
          </div>
          <p className="mt-3 text-base text-white/85" data-testid="standing-msg">
            {iAmLeader
              ? `🎉 ${t("ambassador_page.you_are_ambassador", { club: apelido })}`
              : t("ambassador_page.missing", { count: missing, club: apelido })}
          </p>
        </section>

        {/* 3) CONVIDE A TROPA (modal que já existe: WhatsApp, Telegram, E-mail, compartilhar, copiar) */}
        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-4">
          <p className="mb-3 flex items-center gap-2 text-lg font-black uppercase">
            <Megaphone className="h-5 w-5" style={{ color: team.palette.accent }} /> {t("ambassador_page.invite_title")}
          </p>
          <div className="flex gap-2">
            <input readOnly value={inviteUrl} className="min-w-0 flex-1 rounded-2xl bg-white/5 px-3 py-3 text-xs" aria-label={t("ambassador_page.your_link")} />
            <button onClick={copyLink} className="flex shrink-0 items-center gap-1.5 rounded-2xl px-4 text-sm font-extrabold text-white" style={{ backgroundColor: "#FF5500" }} data-testid="copy-link">
              {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />} {t("ambassador_page.copy")}
            </button>
          </div>
          {/* botões nas cores das marcas (WhatsApp verde, Telegram azul, E-mail cinza, Compartilhar laranja) */}
          <div className="mt-3 grid grid-cols-2 gap-2.5" data-testid="share-buttons">
            <a href={`https://wa.me/?text=${encodeURIComponent(shareText)}`} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white active:scale-[0.98]" style={{ backgroundColor: "#25D366" }} data-testid="share-whatsapp">
              <MessageCircle className="h-5 w-5" /> WhatsApp
            </a>
            <a href={`https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(shareBody)}`} target="_blank" rel="noopener noreferrer" className="flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white active:scale-[0.98]" style={{ backgroundColor: "#0088CC" }} data-testid="share-telegram">
              <Send className="h-5 w-5" /> Telegram
            </a>
            <a href={`mailto:?subject=${encodeURIComponent("Heart Club")}&body=${encodeURIComponent(shareText)}`} className="flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white active:scale-[0.98]" style={{ backgroundColor: "#5A5A5A" }} data-testid="share-email">
              <Mail className="h-5 w-5" /> E-mail
            </a>
            <button onClick={() => setShareOpen(true)} className="flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-extrabold text-white active:scale-[0.98]" style={{ backgroundColor: "#FF5500" }} data-testid="open-share">
              <Share2 className="h-5 w-5" /> {t("ambassador_page.share")}
            </button>
          </div>
        </section>
        <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={myCode ?? user?.id} />

        {/* 4) DISPUTA PELO POSTO */}
        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-4" data-testid="disputa">
          <p className="mb-3 flex items-center gap-2 text-lg font-black uppercase">
            <Crown className="h-5 w-5 text-yellow-400" /> {t("ambassador_page.contest_title")}
          </p>
          {(disputa?.top?.length ?? 0) === 0 ? (
            <p className="py-4 text-center text-sm italic text-white/50">{t("ambassador_page.contest_empty")}</p>
          ) : (
            <div className="space-y-1.5">
              {disputa!.top.map((s) => (
                <div
                  key={s.pos}
                  className={`flex items-center gap-3 rounded-2xl px-3 py-3 ${s.is_me ? "border" : ""}`}
                  style={s.is_me ? { borderColor: team.palette.accent, backgroundColor: `${team.palette.accent}1F` } : undefined}
                  data-testid={s.is_me ? "contest-me" : "contest-row"}
                >
                  <span className="w-8 text-center text-xl">{MEDALS[s.pos - 1] ?? ordinalPt(s.pos)}</span>
                  <div className="min-w-0 flex-1">
                    <p className={`truncate text-base ${s.is_me ? "font-black" : ""}`}>
                      {s.nome}
                      {s.is_me && <span> · {t("ambassador_page.you")}</span>}
                    </p>
                    {s.cidade && <p className="truncate text-xs text-white/50">{s.cidade}</p>}
                  </div>
                  <p className="shrink-0 text-base font-black">{s.indicados}</p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 5) SUAS ÚLTIMAS INDICAÇÕES */}
        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-4" data-testid="latest-referrals">
          <p className="mb-3 text-lg font-black uppercase">{t("ambassador_page.latest_title")}</p>
          {referrals.length === 0 ? (
            <p className="py-3 text-center text-sm italic text-white/50">{t("ambassador_page.latest_empty")}</p>
          ) : (
            <ul className="space-y-2">
              {referrals.map((r) => (
                <li key={r.indicado_id} className="flex items-center justify-between gap-3 text-base" data-testid="referral-row">
                  <span className="min-w-0 truncate">{t("ambassador_page.voted_by_link", { name: shortName(r.nome) })}</span>
                  <span className="shrink-0 text-xs text-white/50">{timeAgoPt(r.voto_created_at)}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Cidades fanáticas (público) */}
        <FanaticCities limit={12} />
      </main>
    </div>
  );
}
