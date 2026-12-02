/**
 * 📁 src/pages/Stats.tsx
 * 🏆 RANKING GLOBAL — Heart Club (v2)
 * - Emblemas reais via clubes_cache → CLUBS_DATA → Clearbit
 * - Censo de bairros detalhado (modo Cidade)
 * - Radar de rivalidade infalível (até 3 rivais históricos)
 * - Busca discreta no header
 * - Convite com link /convite?ref={user.id}
 */

import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Loader2, LogOut, Search, Globe, Flag, MapPin, Building2, Home,
  TrendingUp, TrendingDown, Trophy, Swords, Target, Share2, Copy, Sparkles, Crown, Zap,
  Radar, Megaphone, Heart,
} from "lucide-react";
import ShareTropaModal from "@/components/dashboard/ShareTropaModal";
import RivalsColumn from "@/components/dashboard/RivalsColumn";
import SocioEconomicGate from "@/components/SocioEconomicGate";
import RaioXTorcida from "@/components/stats/RaioXTorcida";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useToast } from "@/hooks/use-toast";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { supabase } from "@/integrations/supabase/client";
import { searchClubsWithFallback } from "@/lib/search-clubs";
import { ClubLogo } from "@/components/ClubLogo";
import { scopeTotal, shareText } from "@/lib/vote-share";
import { MasterTotalVotes } from "@/components/stats/MasterTotalVotes";
import { getHistoricalRivals } from "@/lib/rivalries";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { TeamHeroBanner, TeamStrip } from "@/components/TeamHeroBanner";
import { LeadersPodium, type PodiumEntry } from "@/components/stats/LeadersPodium";
import LanguageSwitcher from "@/components/LanguageSwitcher";
import { NotificationBell } from "@/components/notifications/NotificationBell";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import { ordinalPt, percentText } from "@/lib/vote-visibility";
import { HEART_ORANGE } from "@/lib/entry-accent";
import logoImg from "@/assets/logo-384.png";

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

const fmt = (n: number) => (n || 0).toLocaleString("pt-BR");
const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

// ─────────────────────────────────────────────────────────
// Types
// ─────────────────────────────────────────────────────────

type Level = "global" | "country" | "state" | "city" | "neighborhood";
interface RankRow { club: string; votes: number; growth_24h: number; growth_7d: number; }
interface RegionOpt { name: string; votes: number; }
interface NeighborhoodRow { neighborhood: string; votes: number; }

const LEVEL_ICONS: Record<Level, any> = {
  global: Globe,
  country: Flag,
  state: MapPin,
  city: Building2,
  neighborhood: Home,
};

// ─────────────────────────────────────────────────────────
// Page
// ─────────────────────────────────────────────────────────

const Stats = () => {
  const navigate = useNavigate();
  const { user } = useUser();
  const { toast } = useToast();
  const { t, language } = useTranslationApp();
  const levelLabel = (lv: Level) => t(`ranking.scope.${lv}`);

  // ROI tracking — counts /stats page views for the Revenue Terminal
  useEffect(() => {
    try {
      const k = "heartclub_stats_views";
      const n = parseInt(localStorage.getItem(k) || "0", 10) + 1;
      localStorage.setItem(k, String(n));
    } catch {}
  }, []);

  // Clube "em exibição" — compartilhado com Dashboard e Mapa de Calor via
  // ViewedClubContext, pra pesquisar um clube aqui e ver o mesmo clube nas
  // outras páginas, até o torcedor voltar pro próprio time do coração.
  const { viewedClubName: clubName, setViewedClubName: setClubName, heartClubName, isViewingHeart } = useViewedClub();
  const [userVote, setUserVote] = useState<{ pais?: string; estado?: string; cidade?: string; bairro?: string }>({});

  const [level, setLevel] = useState<Level>("global");
  const [scope, setScope] = useState<{ country?: string; state?: string; city?: string; neighborhood?: string }>({});

  const [ranking, setRanking] = useState<RankRow[]>([]);
  const [prevRanking, setPrevRanking] = useState<Map<string, number>>(new Map());
  const [regionOptions, setRegionOptions] = useState<RegionOpt[]>([]);
  const [loadingRanking, setLoadingRanking] = useState(false);

  const [neighborhoods, setNeighborhoods] = useState<NeighborhoodRow[]>([]);
  const [loadingNeighborhoods, setLoadingNeighborhoods] = useState(false);

  // Logo cache: club name → escudo_url (clubes_cache)
  const [logoMap, setLogoMap] = useState<Map<string, string>>(new Map());
  const fetchedLogosRef = useRef<Set<string>>(new Set());

  // Header search
  const [searchOpen, setSearchOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchResults, setSearchResults] = useState<any[]>([]);
  const [isSearching, setIsSearching] = useState(false);

  // Share modal (Convocar a Tropa)
  const [shareOpen, setShareOpen] = useState(false);

  // Visual novo: aba Coração | Simpatia, "Ver todos os clubes" e a região em que a tela abre (a do torcedor)
  const [mode, setMode] = useState<"heart" | "sympathy">("heart");
  const [sympRows, setSympRows] = useState<RankRow[]>([]);
  const [showAll, setShowAll] = useState(false);
  const [levelTouched, setLevelTouched] = useState(false);

  // Rivais autônomos via clubes_cache.rivais (qualquer clube do mundo)
  const [cacheRivals, setCacheRivals] = useState<string[]>([]);
  useEffect(() => {
    if (!clubName) { setCacheRivals([]); return; }
    (async () => {
      const { data } = await supabase
        .from("clubes_cache")
        .select("rivais")
        .ilike("nome", clubName)
        .maybeSingle();
      const arr = (data?.rivais as string[] | null) || [];
      setCacheRivals(Array.isArray(arr) ? arr.filter(Boolean) : []);
    })();
  }, [clubName]);

  // ─── Load vote location (o nome do clube em si vem do ViewedClubContext) ───
  useEffect(() => {
    if (!user) return;
    (async () => {
      const { data } = await supabase
        .from("votos")
        .select("voto_pais, pais, estado, voto_cidade, cidade, bairro")
        .eq("user_id", user.id)
        .eq("is_original_vote", true)
        .maybeSingle();
      if (data) {
        setUserVote({
          pais: data.voto_pais || data.pais || undefined,
          estado: data.estado || undefined,
          cidade: data.voto_cidade || data.cidade || undefined,
          bairro: data.bairro || undefined,
        });
      }
    })();
  }, [user]);

  // ─── Compute scope value ───
  const scopeValue = useMemo(() => {
    if (level === "global") return null;
    if (level === "country") return scope.country || userVote.pais || null;
    if (level === "state") return scope.state || userVote.estado || null;
    if (level === "city") return scope.city || userVote.cidade || null;
    if (level === "neighborhood") return scope.neighborhood || userVote.bairro || null;
    return null;
  }, [level, scope, userVote]);

  // ─── Fetch ranking ───
  const fetchRanking = useCallback(async () => {
    setLoadingRanking(true);
    setPrevRanking(new Map(ranking.map((r, i) => [r.club, i])));
    const { data, error } = await supabase.rpc("get_ranking_with_growth", {
      p_level: level, p_value: scopeValue, p_limit: 50,
    });
    if (!error && data) {
      setRanking((data as any[]).map((r) => ({
        club: r.club, votes: Number(r.votes),
        growth_24h: Number(r.growth_24h), growth_7d: Number(r.growth_7d),
      })));
    } else { setRanking([]); }
    setLoadingRanking(false);
  }, [level, scopeValue]);

  useEffect(() => { fetchRanking(); /* eslint-disable-next-line */ }, [level, scopeValue]);

  // ─── Fetch region options ───
  useEffect(() => {
    if (level === "global") { setRegionOptions([]); return; }
    let parent: string | null = null;
    if (level === "state") parent = scope.country || userVote.pais || null;
    if (level === "city") parent = scope.state || userVote.estado || null;
    if (level === "neighborhood") parent = scope.city || userVote.cidade || null;
    (async () => {
      const { data } = await supabase.rpc("get_distinct_regions", { p_level: level, p_parent: parent });
      setRegionOptions((data as any[])?.map((r) => ({ name: r.name, votes: Number(r.votes) })) || []);
    })();
  }, [level, scope, userVote]);

  // ─── Fetch neighborhood census (city mode) ───
  useEffect(() => {
    const city = level === "city" ? scopeValue : null;
    if (!clubName || !city) { setNeighborhoods([]); return; }
    setLoadingNeighborhoods(true);
    (async () => {
      const { data } = await supabase.rpc("get_heatmap_neighborhoods", {
        p_club_name: clubName, p_city: city,
      });
      setNeighborhoods(((data as any[]) || []).map((n) => ({
        neighborhood: n.neighborhood, votes: Number(n.votes),
      })));
      setLoadingNeighborhoods(false);
    })();
  }, [clubName, level, scopeValue]);

  // ─── Resolve logos via clubes_cache for visible clubs ───
  useEffect(() => {
    const targets = new Set<string>();
    ranking.forEach((r) => targets.add(r.club));
    sympRows.forEach((r) => targets.add(r.club));
    if (clubName) targets.add(clubName);
    getHistoricalRivals(clubName, 3).forEach((r) => targets.add(r));

    const toFetch = Array.from(targets).filter(
      (c) => c && !fetchedLogosRef.current.has(norm(c)),
    );
    if (toFetch.length === 0) return;
    toFetch.forEach((c) => fetchedLogosRef.current.add(norm(c)));

    (async () => {
      // Match acento-insensível e tolerante a sufixos (ex.: "Atlético-GO" ↔ "Atletico Goianiense")
      const { data } = await supabase
        .from("clubes_cache")
        .select("nome, escudo_url")
        .not("escudo_url", "is", null);
      if (data && data.length) {
        const cache = data as Array<{ nome: string; escudo_url: string }>;
        setLogoMap((prev) => {
          const next = new Map(prev);
          for (const target of toFetch) {
            const nt = norm(target);
            // 1) match exato normalizado
            let hit = cache.find((r) => norm(r.nome) === nt);
            // 2) prefixo (cobre "Atlético-GO" ⊂ "Atletico Goianiense" via primeira palavra)
            if (!hit) {
              const head = nt.split(/[\s\-]/)[0];
              if (head && head.length >= 4) {
                hit = cache.find((r) => norm(r.nome).startsWith(head));
              }
            }
            // 3) inclui token significativo
            if (!hit) {
              hit = cache.find((r) => {
                const nr = norm(r.nome);
                return nr.includes(nt) || nt.includes(nr);
              });
            }
            if (hit?.escudo_url) next.set(nt, hit.escudo_url);
          }
          return next;
        });
      }
    })();
  }, [ranking, sympRows, clubName]);

  const logoFor = useCallback((club: string) => logoMap.get(norm(club)) || "", [logoMap]);

  // ─── Derived: position + targets ───
  const myIdx = ranking.findIndex((r) => r.club === clubName);
  // Fatia de cada clube nos votos do Heart Club neste recorte (só quando o total é conhecido: lista não cheia)
  const rankTotal = scopeTotal(ranking, 50);
  const myRow = myIdx >= 0 ? ranking[myIdx] : null;
  const aboveRow = myIdx > 0 ? ranking[myIdx - 1] : null;
  const top10Row = ranking[9];

  const historicalRivals = useMemo(() => {
    const merged: string[] = [];
    const push = (n: string) => {
      if (!n) return;
      if (!merged.some((x) => norm(x) === norm(n))) merged.push(n);
    };
    cacheRivals.forEach(push);
    getHistoricalRivals(clubName, 3).forEach(push);
    return merged.slice(0, 3);
  }, [clubName, cacheRivals]);
  const rivalRows = useMemo(
    () => historicalRivals.map((name) => {
      const row = ranking.find((r) => norm(r.club) === norm(name));
      return { name, row };
    }),
    [historicalRivals, ranking],
  );

  const positionDelta = (club: string, currentIdx: number) => {
    const prev = prevRanking.get(club);
    if (prev === undefined || prev === currentIdx) return 0;
    return prev - currentIdx;
  };

  const hypeMessage = useMemo(() => {
    if (!myRow) return t("ranking.hype.no_votes");
    if (myRow.growth_24h >= 50) return t("ranking.hype.explosive");
    if (myIdx === 0) return t("ranking.hype.domination");
    if (myIdx < 3) return t("ranking.hype.podium");
    if (myRow.growth_7d > 0) return t("ranking.hype.growing");
    return t("ranking.hype.default");
  }, [myRow, myIdx, t]);

  const goals = useMemo(() => {
    const list: string[] = [];
    if (myRow && aboveRow) {
      const diff = aboveRow.votes - myRow.votes + 1;
      list.push(t("ranking.goals.overtake", { votes: fmt(diff), club: aboveRow.club }));
    }
    if (myRow && top10Row && myIdx > 9) {
      list.push(t("ranking.goals.top10", {
        votes: fmt(top10Row.votes - myRow.votes + 1),
        scope: levelLabel(level).toLowerCase(),
      }));
    }
    if (level !== "neighborhood" && userVote.bairro) {
      list.push(t("ranking.goals.check_neighborhood", { neighborhood: userVote.bairro }));
    }
    if (myIdx === 0 && myRow) list.push(t("ranking.goals.leader"));
    return list.slice(0, 3);
  }, [myRow, aboveRow, top10Row, myIdx, level, userVote, t]);

  // ─── Search (debounced) ───
  useEffect(() => {
    if (search.length < 3) { setSearchResults([]); return; }
    setIsSearching(true);
    const t = setTimeout(async () => {
      setSearchResults(await searchClubsWithFallback(search, 8));
      setIsSearching(false);
    }, 350);
    return () => clearTimeout(t);
  }, [search]);

  // ─── Visual novo: ranking de SIMPATIA (clubes mais escolhidos como simpatia) ───
  useEffect(() => {
    if (mode !== "sympathy") return;
    let off = false;
    (async () => {
      try {
        const { data } = await supabase.rpc("get_sympathy_ranking", { p_limit: 50 });
        if (!off) setSympRows(((data as any[]) || []).map((r) => ({ club: r.club, votes: Number(r.votes), growth_24h: 0, growth_7d: 0 })));
      } catch {
        if (!off) setSympRows([]);
      }
    })();
    return () => { off = true; };
  }, [mode]);

  // Abre na região do torcedor (o país dele), a menos que ele já tenha escolhido outra
  useEffect(() => {
    if (!levelTouched && userVote.pais && level === "global") setLevel("country");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userVote.pais]);

  // ─── Invite link ───
  const inviteLink = useMemo(() => {
    const code = user?.id || "";
    return `${window.location.origin}/convite?ref=${code}`;
  }, [user]);

  const copyInvite = () => {
    navigator.clipboard.writeText(inviteLink);
    toast({ title: t("ranking.invite.copied_title"), description: t("ranking.invite.copied_desc") });
  };

  // ─────────────────────────────────────────────────────────
  // VISUAL NOVO — dados derivados da tela (Coração / Simpatia, região, pódio e lista)
  // ─────────────────────────────────────────────────────────
  const showNumbers = useVoteNumbers();
  const team = useTeamPalette(clubName);
  const shown = mode === "heart" ? ranking : sympRows;
  const shownIdx = shown.findIndex((r) => norm(r.club) === norm(clubName || ""));
  const shownRow = shownIdx >= 0 ? shown[shownIdx] : null;
  const shownAbove = shownIdx > 0 ? shown[shownIdx - 1] : null;
  const shownTotal = scopeTotal(shown, 50);
  const countryPt = (c?: string | null) => (c && /^brazil$/i.test(c.trim()) ? "Brasil" : c || "");
  const scopeName = level === "global" || mode === "sympathy" ? t("ranking.new.pill_world") : countryPt(scopeValue) || levelLabel(level);
  const posScopeText =
    mode === "sympathy" || level === "global"
      ? t("ranking.new.pos_world")
      : level === "country"
        ? t("ranking.new.pos_in_country", { scope: scopeName })
        : t("ranking.new.pos_in", { scope: scopeName });

  // posição de uma semana atrás (votos de hoje menos o crescimento de 7 dias): "▲ 2 na semana"
  const weekDelta = useMemo(() => {
    if (mode !== "heart" || shownIdx < 0) return null;
    const prev = [...ranking].map((r) => ({ club: r.club, v: r.votes - r.growth_7d })).sort((a, b) => b.v - a.v);
    const prevIdx = prev.findIndex((r) => norm(r.club) === norm(clubName || ""));
    return prevIdx < 0 ? null : prevIdx - shownIdx;
  }, [mode, ranking, shownIdx, clubName]);

  const pills: { level: Level; label: string }[] = (
    [
      { level: "global" as Level, label: t("ranking.new.pill_world") },
      { level: "country" as Level, label: userVote.pais ? countryPt(userVote.pais) : levelLabel("country") },
      { level: "state" as Level, label: userVote.estado || levelLabel("state") },
      { level: "city" as Level, label: userVote.cidade || levelLabel("city") },
      { level: "neighborhood" as Level, label: t("ranking.new.pill_my_hood") },
    ] as { level: Level; label: string }[]
  ).filter((p) => p.level === "global" || p.level === "country" || (p.level === "state" && (userVote.estado || level === "state")) || (p.level === "city" && (userVote.cidade || level === "city")) || (p.level === "neighborhood" && (userVote.bairro || level === "neighborhood")));

  const pctOf = (v: number) => percentText(v, shownTotal);
  const leaders: PodiumEntry[] = shown.slice(0, 3).map((r) => ({
    club: r.club,
    logo: logoFor(r.club),
    pct: pctOf(r.votes),
    votesText: showNumbers ? `${fmt(r.votes)} ${t("ranking.table.votes_label")}` : null,
    isMine: norm(r.club) === norm(clubName || ""),
  }));
  const rest = shown.slice(3);
  const maxVotes = Math.max(1, shown[0]?.votes || 1);
  const restVisible = showAll ? rest : rest.slice(0, 6);
  const mineHidden = shownIdx >= 3 && !restVisible.some((r) => norm(r.club) === norm(clubName || ""));

  const subtitleParts = [team.nickname, team.city ? team.city.split(",").slice(0, 2).join(",").trim() : null, team.founded ? t("ranking.new.since", { year: team.founded }) : null].filter(Boolean);

  const renderRow = (r: RankRow, rank: number) => {
    const mine = norm(r.club) === norm(clubName || "");
    const pct = pctOf(r.votes);
    return (
      <div
        key={r.club}
        className={`flex items-center gap-3 rounded-2xl px-3 py-3 ${mine ? "border" : ""}`}
        style={mine ? { borderColor: team.palette.accent, backgroundColor: `${team.palette.accent}1F` } : undefined}
        data-testid={mine ? "my-row" : "rank-row"}
      >
        <span className="w-9 text-center text-base font-black text-white/60">{ordinalPt(rank)}</span>
        <ClubLogo clubName={r.club} src={logoFor(r.club)} alt={r.club} size="sm" />
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-2">
            <p className={`truncate text-base ${mine ? "font-black text-white" : "text-white/90"}`}>
              {r.club}
              {mine && <span> · {t("ranking.new.your_team")}</span>}
            </p>
            <span className="shrink-0 text-base text-white/70" data-testid="row-share">
              {pct ?? ""}
            </span>
          </div>
          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-white/10">
            <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.round((r.votes / maxVotes) * 100))}%`, backgroundColor: mine ? team.palette.accent : HEART_ORANGE }} />
          </div>
          {showNumbers && <p className="mt-0.5 text-[10px] text-white/40">{fmt(r.votes)} {t("ranking.table.votes_label")}</p>}
        </div>
      </div>
    );
  };

  // ─────────────────────────────────────────────────────────
  // Render
  // ─────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-black pb-24 text-white">
      {/* o ranking é aberto para todos: nada de pedir profissão antes (a pergunta virou um cartão opcional no painel) */}
      <TeamStrip palette={team.palette} />
      {/* CABEÇALHO PRETO: logo, idioma, busca e notificações */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-black/95 px-4 py-2 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3">
          <img src={logoImg} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" />
          <div className="relative flex items-center gap-1.5">
            <span className="flex items-center rounded-full border border-white/10 bg-white/5 pl-3 text-xs font-bold text-white/80">
              {(language || "pt").toUpperCase()}
              <LanguageSwitcher />
            </span>
            {!searchOpen ? (
              <Button size="icon" variant="ghost" onClick={() => setSearchOpen(true)} title={t("ranking.search.tooltip")} className="rounded-full border border-white/10 bg-white/5">
                <Search className="h-4 w-4" />
              </Button>
            ) : (
              <div className="flex h-10 w-[200px] items-center gap-1 rounded-full border border-white/10 bg-white/5 pl-3 pr-1 md:w-[280px]">
                <Search className="h-3.5 w-3.5 text-white/50" />
                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onBlur={() => setTimeout(() => { if (!search) setSearchOpen(false); }, 200)}
                  placeholder={t("ranking.search.placeholder")}
                  className="flex-1 bg-transparent text-xs outline-none placeholder:text-white/40"
                />
                {isSearching && <Loader2 className="h-3 w-3 animate-spin text-white/60" />}
              </div>
            )}
            <NotificationBell userId={user?.id} />
            {searchOpen && searchResults.length > 0 && (
              <div className="absolute right-0 top-12 z-50 max-h-[60vh] w-[300px] overflow-y-auto rounded-xl border border-white/10 bg-zinc-950 p-2 shadow-2xl">
                {searchResults.map((c, i) => (
                  <button
                    key={i}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      setClubName(c.name, c.api_id); setSearch(""); setSearchResults([]); setSearchOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-lg p-2 text-left transition hover:bg-white/10"
                  >
                    <ClubLogo clubName={c.name} src={c.logo} alt={c.name} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-black">{c.name}</p>
                      <p className="truncate text-[10px] text-white/50">{c.location}</p>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-5 px-4 pt-5">
        <div>
          <h1 className="text-[40px] font-black not-italic uppercase leading-none tracking-tighter">{t("ranking.new.title")}</h1>
          <p className="mt-1 text-base text-white/65">{t("ranking.new.subtitle")}</p>
        </div>

        {/* soma de todos os votos do Heart Club: só o dono vê */}
        <MasterTotalVotes />

        {/* ♥ Coração | 🤝 Simpatia */}
        <div className="grid grid-cols-2 gap-1 rounded-3xl border border-white/10 bg-white/[0.03] p-1.5" role="tablist">
          {(["heart", "sympathy"] as const).map((m) => (
            <button
              key={m}
              role="tab"
              aria-selected={mode === m}
              onClick={() => setMode(m)}
              data-testid={`tab-${m}`}
              className={`rounded-2xl py-3 text-lg font-bold transition ${mode === m ? "text-white" : "text-white/60"}`}
              style={mode === m ? { backgroundColor: HEART_ORANGE } : undefined}
            >
              {m === "heart" ? `♥ ${t("ranking.new.tab_heart")}` : `🤝 ${t("ranking.new.tab_sympathy")}`}
            </button>
          ))}
        </div>

        {/* regiões: Mundo · Brasil · Estado · Cidade · Meu bairro (abre na região do torcedor) */}
        {mode === "heart" && (
          <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 scrollbar-none" data-testid="region-pills">
            {pills.map((p) => {
              const active = level === p.level;
              return (
                <button
                  key={p.level}
                  onClick={() => { setLevelTouched(true); setLevel(p.level); setScope({}); }}
                  className={`shrink-0 rounded-full border px-5 py-2.5 text-base font-semibold transition ${active ? "border-white bg-white text-black" : "border-white/15 bg-white/[0.03] text-white/80"}`}
                  data-testid={`pill-${p.level}`}
                >
                  {p.level === "global" ? "🌐 " : ""}{p.label}
                </button>
              );
            })}
          </div>
        )}
        {mode === "heart" && level !== "global" && regionOptions.length > 1 && (
          <div className="-mx-1 flex gap-1.5 overflow-x-auto px-1 scrollbar-none">
            {regionOptions.slice(0, 20).map((r) => {
              const sel = scopeValue === r.name;
              return (
                <button
                  key={r.name}
                  onClick={() => setScope((s) => ({ ...s, [level]: r.name }))}
                  className={`shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold transition ${sel ? "border text-white" : "bg-white/5 text-white/60"}`}
                  style={sel ? { borderColor: team.palette.accent, backgroundColor: `${team.palette.accent}33` } : undefined}
                >
                  {r.name}{showNumbers && <span className="opacity-60"> · {fmt(r.votes)}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* RADAR ATIVO — aparece quando o torcedor está vendo outro clube pesquisado */}
        {!isViewingHeart && clubName && (
          <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-white/60">
              {t("ranking.new.tag_radar")}: <span className="text-white">{clubName}</span>
            </p>
            <button onClick={() => heartClubName && setClubName(heartClubName)} className="flex shrink-0 items-center gap-1 text-[11px] font-black uppercase" style={{ color: team.palette.accent }}>
              <Heart className="h-3 w-3 fill-current" /> {t("navbar.back_to_heart")}
            </button>
          </div>
        )}

        {/* BANNER DO TIME (cor principal + 3 listras nas cores secundárias) */}
        {clubName && (
          <TeamHeroBanner
            palette={team.palette}
            clubName={clubName}
            crest={team.crest || logoFor(clubName)}
            tag={<>♥ {isViewingHeart ? t("ranking.new.tag_heart") : t("ranking.new.tag_radar")}</>}
            title={clubName}
            subtitle={subtitleParts.join(" · ")}
            stats={
              shownRow
                ? [
                    { label: posScopeText, value: ordinalPt(shownIdx + 1) },
                    ...(weekDelta !== null ? [{ label: t("ranking.new.week"), value: weekDelta > 0 ? `▲ ${weekDelta}` : weekDelta < 0 ? `▼ ${Math.abs(weekDelta)}` : "= 0" }] : []),
                    ...(pctOf(shownRow.votes) ? [{ label: t("ranking.new.of_votes"), value: pctOf(shownRow.votes)! }] : []),
                  ]
                : []
            }
          />
        )}
        <span className="sr-only" data-testid="my-share">{shownRow && pctOf(shownRow.votes) ? pctOf(shownRow.votes) : ""}</span>

        {/* FALTA POUCO + CONVOCAR A TROPA */}
        <div className="flex items-center justify-between gap-3 rounded-3xl border border-white/10 bg-white/[0.03] p-3">
          <p className="min-w-0 flex-1 text-base text-white/85" data-testid="goal-line">
            {shownRow && shownAbove ? (
              <>🎯 {t("ranking.new.close_to")} <b className="text-white">{shownAbove.club}</b>!</>
            ) : shownRow && shownIdx === 0 ? (
              <>👑 {t("ranking.new.leader_msg")}</>
            ) : (
              <>🎯 {t("ranking.new.no_row_msg")}</>
            )}
          </p>
          <button onClick={() => setShareOpen(true)} className="flex shrink-0 items-center gap-2 rounded-2xl bg-white px-4 py-3 text-base font-extrabold text-black active:scale-95">
            <Megaphone className="h-4 w-4 text-red-600" /> {t("ranking.cta.rally")}
          </button>
        </div>
        <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={user?.id} />

        {/* OS LÍDERES — pódio em velas */}
        <section className="rounded-3xl border border-white/10 bg-zinc-950 p-4">
          <p className="mb-4 flex items-center gap-2 text-lg font-black uppercase">
            <Trophy className="h-5 w-5 text-yellow-400" /> {t("ranking.new.leaders", { scope: scopeName.toUpperCase() })}
            {loadingRanking && <Loader2 className="h-4 w-4 animate-spin text-white/50" />}
          </p>
          {shown.length === 0 && !loadingRanking ? (
            <p className="p-6 text-center text-sm italic text-white/40">{t("ranking.empty_state")}</p>
          ) : (
            <LeadersPodium entries={leaders} accent={team.palette.accent} />
          )}
        </section>

        {/* DO 4º EM DIANTE */}
        {rest.length > 0 && (
          <section className="rounded-3xl border border-white/10 bg-zinc-950 p-3">
            {shownTotal && <p className="px-2 pb-2 text-[10px] text-white/50" data-testid="share-note">{t("ranking.share_hint")}</p>}
            <div className="divide-y divide-white/5">
              {restVisible.map((r, i) => renderRow(r, 4 + i))}
              {mineHidden && shownRow && (
                <div className="pt-2">{renderRow(shownRow, shownIdx + 1)}</div>
              )}
            </div>
            {rest.length > 6 && (
              <button onClick={() => setShowAll((v) => !v)} className="mx-auto mt-3 block text-lg font-bold" style={{ color: HEART_ORANGE }} data-testid="see-all">
                {showAll ? t("ranking.new.see_less") : t("ranking.new.see_all")}
              </button>
            )}
          </section>
        )}
        {shown.length > 0 && shown.length <= 3 && shownTotal && <p className="px-2 text-[10px] text-white/50" data-testid="share-note">{t("ranking.share_hint")}</p>}

        {/* RAIO-X DA TORCIDA — números somados do clube em exibição (o do coração ou o pesquisado) */}
        <RaioXTorcida clubName={clubName} onRally={() => setShareOpen(true)} />

        {/* CENSO DE BAIRROS (modo Cidade): participação de cada bairro; a quantidade só aparece depois de 10.000 votos */}
        {level === "city" && scopeValue && clubName && mode === "heart" && (
          <section className="overflow-hidden rounded-3xl border border-white/10 bg-zinc-950">
            <div className="flex items-center justify-between border-b border-white/10 p-4">
              <p className="flex items-center gap-2 font-black">
                <Home className="h-4 w-4" style={{ color: team.palette.accent }} />
                {t("ranking.census.title", { club: clubName, city: scopeValue })}
              </p>
              {loadingNeighborhoods && <Loader2 className="h-4 w-4 animate-spin" />}
            </div>
            {neighborhoods.length === 0 && !loadingNeighborhoods ? (
              <p className="p-6 text-center text-sm italic text-white/40">{t("ranking.census.empty")}</p>
            ) : (
              <div className="max-h-[420px] divide-y divide-white/5 overflow-y-auto">
                {neighborhoods.map((n, i) => {
                  const isMine = userVote.bairro && norm(userVote.bairro) === norm(n.neighborhood);
                  const hoodTotal = neighborhoods.reduce((s, x) => s + x.votes, 0);
                  return (
                    <div key={n.neighborhood + i} className="flex items-center gap-3 p-3" style={isMine ? { backgroundColor: `${team.palette.accent}1F` } : undefined}>
                      <span className="w-8 text-center text-xs font-black text-white/60">{ordinalPt(i + 1)}</span>
                      <p className={`flex-1 truncate text-sm ${isMine ? "font-black text-white" : "text-white/85"}`}>{n.neighborhood}{isMine ? ` · ${t("ranking.new.your_team")}` : ""}</p>
                      <p className="text-sm font-black tabular-nums text-white">
                        {showNumbers ? (<>{fmt(n.votes)} <span className="text-[10px] font-bold text-white/40">{t("ranking.table.votes_label")}</span></>) : (percentText(n.votes, hoodTotal) ?? "")}
                      </p>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
};

export default Stats;
