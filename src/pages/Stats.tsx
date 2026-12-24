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
  Radar, Megaphone, Heart, ChevronRight,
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
import { TeamStripes } from "@/components/TeamHeroBanner";
import { crestPlateBg } from "@/lib/team-palette";
import { ClubSearchSheet, roundBtn } from "@/components/hc/ClubSearchSheet";
import { clubDisplayName, countryDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";
import { useSlidingIndicator } from "@/hooks/useSlidingIndicator";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { useVoteNumbers } from "@/hooks/useVoteNumbers";
import { canonicalClubKey } from "@/lib/canonical-club";
import { ordinalPt, percentText } from "@/lib/vote-visibility";
import { buildRankingShareText } from "@/lib/ranking-share-text";
import CopyRankingButton from "@/components/stats/CopyRankingButton";
import ShareButton from "@/components/clube/tabela/ShareButton";
import RankingShareCard, { PodiumSpot, type RankingShareRow } from "@/components/stats/RankingShareCard";

// ─────────────────────────────────────────────────────────
// Helpers
// ─────────────────────────────────────────────────────────

const fmt = (n: number) => (n || 0).toLocaleString("pt-BR");
const norm = (s: string) =>
  (s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim();

/** País canônico p/ o recorte: "BR", "Brazil" e "Brasil" são o mesmo país (os votos foram gravados
 *  com as três grafias — sem unificar, o Ranking do Brasil subconta e o percentual infla). */
const canonPais = (v?: string | null): string | undefined => {
  const s = (v || "").trim();
  if (!s) return undefined;
  return /^(br|brazil|brasil)$/i.test(s) ? "Brasil" : s;
};

/** Índice do clube na lista: nome exato (sem acento/caixa) ou variante canônica ("Goiânia" × "Goiânia Esporte Clube"). */
const findClubIdx = (rows: { club: string }[], name?: string | null): number => {
  if (!name) return -1;
  let i = rows.findIndex((r) => norm(r.club) === norm(name));
  if (i < 0) {
    const k = canonicalClubKey(name);
    i = k ? rows.findIndex((r) => canonicalClubKey(r.club) === k) : -1;
  }
  return i;
};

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
  const [regionsLoading, setRegionsLoading] = useState(true); // a fila de regiões guarda o lugar enquanto carrega
  const [loadingRanking, setLoadingRanking] = useState(true); // começa carregando: o espaço da posição já nasce reservado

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
  // Simpatia por posição (17/12/2026): 0 = todas juntas; 1..4 = 2º, 3º, 4º e 5º time do coração.
  // sympByPos = false quando a função nova do banco ainda não existe: volta ao ranking antigo (até 50, todas juntas).
  const [sympPos, setSympPos] = useState(0);
  const [sympByPos, setSympByPos] = useState(true);
  // "Ranking completo": procurar um clube na lista inteira (ver se o time pequeno já tem voto)
  const [find, setFind] = useState("");
  const listRef = useRef<HTMLElement>(null); // abrir/fechar o ranking completo volta ao começo da lista (onde fica a busca)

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
    if (level === "country") return canonPais(scope.country || userVote.pais) || null;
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
      // Todos os clubes do recorte (o teto de 200 foi retirado na migration 2026120613/14):
      // votou, o clube tem posição aqui — não só os 50 primeiros.
      p_level: level, p_value: scopeValue, p_limit: 100000,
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
    if (level === "state") parent = canonPais(scope.country || userVote.pais) || null;
    if (level === "city") parent = scope.state || userVote.estado || null;
    if (level === "neighborhood") parent = scope.city || userVote.cidade || null;
    let alive = true;
    setRegionsLoading(true);
    (async () => {
      const { data } = await supabase.rpc("get_distinct_regions", { p_level: level, p_parent: parent });
      if (!alive) return;
      setRegionOptions((data as any[])?.map((r) => ({ name: r.name, votes: Number(r.votes) })) || []);
      setRegionsLoading(false);
    })();
    return () => { alive = false; };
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
  const myIdx = findClubIdx(ranking, clubName);
  // Fatia de cada clube nos votos do Heart Club neste recorte (a lista agora vem completa: total conhecido)
  const rankTotal = scopeTotal(ranking, Number.POSITIVE_INFINITY);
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
      const toRows = (data: unknown) => ((data as any[]) || []).map((r) => ({ club: r.club, votes: Number(r.votes), growth_24h: 0, growth_7d: 0 }));
      try {
        // lista inteira, por posição (2º a 5º time) ou todas juntas — só votos aprovados, como o ranking do coração
        const { data, error } = await (supabase.rpc as any)("get_sympathy_ranking_pos", { p_position: sympPos, p_limit: 100000 });
        if (!error && Array.isArray(data)) {
          if (!off) { setSympByPos(true); setSympRows(toRows(data)); }
          return;
        }
        // função nova ainda não está no banco: ranking antigo, sem as posições
        const old = await supabase.rpc("get_sympathy_ranking", { p_limit: 50 });
        if (!off) { setSympByPos(false); setSympRows(toRows(old.data)); }
      } catch {
        if (!off) setSympRows([]);
      }
    })();
    return () => { off = true; };
  }, [mode, sympPos]);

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
  const shownIdx = findClubIdx(shown, clubName);
  const shownRow = shownIdx >= 0 ? shown[shownIdx] : null;
  const shownAbove = shownIdx > 0 ? shown[shownIdx - 1] : null;
  const shownTotal = scopeTotal(shown, mode === "heart" || sympByPos ? Number.POSITIVE_INFINITY : 50);
  const countryPt = (c?: string | null) => canonPais(c) || "";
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
    const prevIdx = findClubIdx(prev, clubName);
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
  const LIST_N = 10;
  // posição com empate: quem tem os mesmos votos fica na mesma posição ("2 · empate", "2 · empate", depois 5)
  const rankOf = (i: number) => 1 + shown.filter((x) => x.votes > shown[i].votes).length;
  const tiedAt = (i: number) => shown.some((x, j) => j !== i && x.votes === shown[i].votes);
  const maxVotes = Math.max(1, shown[0]?.votes || 1);
  const findKey = norm(find);
  const listVisible = showAll
    ? findKey
      ? shown.filter((r) => norm(r.club).includes(findKey) || norm(clubDisplayName(r.club)).includes(findKey))
      : shown
    : shown.slice(0, LIST_N);
  // os 3 primeiros ficam no pódio; a lista começa no 4º (na busca do ranking completo, os achados aparecem todos na lista)
  const searching = showAll && !!findKey;
  const listBelow = searching ? listVisible : listVisible.slice(3);
  const mineHidden = shownIdx >= LIST_N && !showAll;
  const myRank = shownIdx >= 0 ? rankOf(shownIdx) : null;
  const myPct = shownRow ? pctOf(shownRow.votes) : null;
  const second = shown[1];
  const scopeKey = mode === "sympathy" ? "symp" : level === "global" ? "global" : level === "country" ? "country" : "in";

  // texto do botão "Copiar ranking": TODOS os times do recorte que a tela está mostrando
  const copyRankingText = () =>
    buildRankingShareText({
      rows: shown,
      limit: shown.length,
      showNumbers,
      pct: pctOf,
      name: clubDisplayName,
      labels: {
        head: t("ranking.copy.head", { title: t(`ranking.new.list_${scopeKey}`, { scope: scopeKey === "country" ? countryDisplayName(scopeName) : scopeName }) }) + (mode === "sympathy" && sympByPos ? ` · ${sympPos > 0 ? t("ranking.new.share_symp_pos", { n: sympPos + 1 }) : t("ranking.new.share_symp_all")}` : ""),
        cta: t("ranking.copy.cta", { url: "www.votenoseutime.com.br" }),
        tie: t("ranking.new.tie"),
        votes: (count: number) => t("ranking.new.votes", { count }),
      },
    });

  // imagem "Compartilhar": top 10 do recorte que a tela está mostrando (mesmos números da lista)
  const listTitle = t(`ranking.new.list_${scopeKey}`, { scope: scopeKey === "country" ? countryDisplayName(scopeName) : scopeName });
  const shareSubtitle = mode === "heart" ? t("ranking.new.share_heart") : sympByPos && sympPos > 0 ? t("ranking.new.share_symp_pos", { n: sympPos + 1 }) : t("ranking.new.share_symp_all");
  const toShareRow = (i: number): RankingShareRow => {
    const r = shown[i];
    const pct = pctOf(r.votes);
    return {
      club: r.club,
      rank: rankOf(i),
      tie: tiedAt(i),
      value: showNumbers ? fmt(r.votes) : (pct ?? ""),
      sub: showNumbers ? pct : null,
      bar: r.votes / maxVotes,
      logo: logoFor(r.club),
      mine: norm(r.club) === norm(clubName || ""),
    };
  };
  const shareFile = `heartclub-ranking-${norm(listTitle).replace(/[^a-z0-9]+/g, "-")}`;

  const heroPill = !shownRow ? null : myRank === 1 && !(shown[1] && shown[1].votes === shownRow.votes) ? t("ranking.new.hero_lead") : (myRank ?? 99) <= 3 ? t("ranking.new.hero_podium") : t("ranking.new.hero_fight");
  const heroLine = shownRow
    ? [showNumbers ? t("ranking.new.votes", { count: shownRow.votes }) : null, myPct ? t("ranking.new.of_hc", { pct: myPct }) : null].filter(Boolean).join(" · ")
    : t("ranking.new.no_row_msg");

  // PRÓXIMAS METAS (antes: "Falta pouco para passar o…"): passar o de cima / defender a ponta, top 10 e o ranking do bairro
  type Goal = { key: string; title: React.ReactNode; sub?: string | null; onClick: () => void; testId?: string };
  const goalsList: Goal[] = [];
  if (shownRow && shownAbove)
    goalsList.push({
      key: "pass",
      testId: "goal-line",
      title: <>{t("ranking.new.close_to")} {clubDisplayName(shownAbove.club)}</>,
      sub: showNumbers ? t("ranking.new.goal_pass_votes", { count: shownAbove.votes - shownRow.votes + 1 }) : pctOf(shownAbove.votes) && myPct ? t("ranking.new.goal_pass_pct", { pct: pctOf(shownAbove.votes), mine: myPct }) : null,
      onClick: () => setShareOpen(true),
    });
  else if (shownRow && shownIdx === 0)
    goalsList.push({
      key: "lead",
      testId: "goal-line",
      title: t("ranking.new.leader_msg"),
      sub: second ? (showNumbers ? t("ranking.new.goal_second_votes", { count: shownRow.votes - second.votes }) : pctOf(second.votes) ? t("ranking.new.goal_second_pct", { pct: pctOf(second.votes) }) : null) : null,
      onClick: () => setShareOpen(true),
    });
  else goalsList.push({ key: "none", testId: "goal-line", title: t("ranking.new.no_row_msg"), onClick: () => setShareOpen(true) });
  if (shownRow && shownIdx > 9 && mode === "heart")
    goalsList.push({ key: "top10", title: t("ranking.new.goal_top10"), sub: showNumbers && top10Row ? t("ranking.new.goal_pass_votes", { count: top10Row.votes - shownRow.votes + 1 }) : null, onClick: () => setShareOpen(true) });
  if (mode === "heart" && level !== "neighborhood" && userVote.bairro)
    goalsList.push({ key: "hood", title: t("ranking.new.goal_hood"), sub: t("ranking.new.goal_hood_sub"), onClick: () => { setLevel("neighborhood"); setScope({}); } });

  const renderRow = (r: RankRow, i: number) => {
    const mine = norm(r.club) === norm(clubName || "");
    const pct = pctOf(r.votes);
    const tie = tiedAt(i);
    return (
      <li
        key={r.club}
        className={cn("flex items-center gap-2.5 rounded-card px-2 py-3 lg:gap-3 lg:px-4", mine && "border border-hc-orange bg-[#1f1409]")}
        data-testid={mine ? "my-row" : "rank-row"}
      >
        <span className={cn("w-7 flex-none text-center font-display text-[22px] font-extrabold", mine ? "text-hc-orange-text" : "text-hc-muted")}>{rankOf(i)}</span>
        <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white lg:h-11 lg:w-11">
          <ClubLogo clubName={r.club} src={logoFor(r.club)} alt={r.club} className="!h-[72%] !w-[72%] object-contain" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex min-w-0 flex-wrap items-baseline gap-x-1 text-[16px] lg:text-[17px]">
            <span className="max-w-full flex-none truncate font-semibold text-hc-text">{clubDisplayName(r.club)}</span>
            {mine && <span className="sr-only"> · {t("ranking.new.your_team")}</span>}
            {tie && <span className="flex-none text-[13px] text-hc-muted lg:text-[14px]">· {t("ranking.new.tie")}</span>}
            {!tie && showNumbers && r.growth_7d > 0 && <span className="flex-none text-[13px] text-hc-muted lg:text-[14px]">· {t("ranking.new.grow_week", { n: r.growth_7d })}</span>}
          </p>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-hc-surface-3">
            <div className="h-full rounded-full" style={{ width: `${Math.max(3, Math.round((r.votes / maxVotes) * 100))}%`, background: mine ? "var(--hc-orange)" : "var(--hc-off)" }} />
          </div>
        </div>
        <div className="w-12 flex-none text-right leading-tight">
          {showNumbers ? (
            <>
              <p className="font-display text-[24px] font-extrabold tabular-nums" data-testid="row-votes">{fmt(r.votes)}</p>
              <p className="text-[13px] text-hc-muted" data-testid="row-share">{pct ?? ""}</p>
            </>
          ) : (
            <p className="font-display text-[22px] font-extrabold tabular-nums" data-testid="row-share">{pct ?? ""}</p>
          )}
        </div>
      </li>
    );
  };

  const card = "rounded-card-lg border border-white/[.07] bg-hc-surface";
  const pillsInd = useSlidingIndicator<HTMLDivElement>(level);
  const h2 = "font-display text-[26px] font-extrabold uppercase leading-tight lg:text-[30px]";

  // ─────────────────────────────────────────────────────────
  // Render (design novo, tela 07)
  // ─────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen overflow-x-hidden bg-hc-bg pb-24 text-hc-text">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        {/* Título + recortes (no computador o segmentado fica à direita do título) */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="font-display text-[44px] font-extrabold leading-none lg:text-[72px]">{t("ranking.new.title")}</h1>
              <p className="mt-1 text-[17px] text-hc-muted lg:text-[20px]">{t("ranking.new.subtitle")}</p>
            </div>
            <button type="button" className={cn(roundBtn, "lg:hidden")} aria-label={t("ranking.search.tooltip")} onClick={() => setSearchOpen(true)} data-testid="search-toggle">
              <Search className="h-5 w-5" strokeWidth={1.8} aria-hidden />
            </button>
          </div>
          {mode === "heart" && (
            <div ref={pillsInd.ref} className="no-scrollbar relative flex gap-0.5 overflow-x-auto rounded-full border border-white/[.08] bg-hc-surface p-1 lg:min-w-[600px] lg:gap-1 lg:p-1.5" data-testid="region-pills" role="tablist">
              <span aria-hidden className={cn("hc-slide-ind rounded-full bg-white", pillsInd.ready && "hc-slide-ind-anim")} style={pillsInd.style} />
              {pills.map((p) => {
                const active = level === p.level;
                return (
                  <button
                    key={p.level}
                    role="tab"
                    aria-selected={active}
                    onClick={() => { setLevel(p.level); setScope({}); }}
                    data-active={active ? "true" : "false"}
                    className={cn("relative z-10 h-11 flex-1 shrink-0 rounded-full px-2.5 text-[15px] font-semibold transition-colors duration-hc-base min-[400px]:px-3.5 lg:h-12 lg:px-4 lg:text-[18px]", active ? cn("text-black", !pillsInd.measured && "bg-white") : "text-hc-text-2")}
                    data-testid={`pill-${p.level}`}
                  >
                    {levelLabel(p.level)}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* soma de todos os votos do Heart Club: só o dono vê */}
        <div className="mt-4 empty:hidden"><MasterTotalVotes /></div>

        {/* qual país/estado/cidade/bairro */}
        {/* enquanto carrega, chips "fantasma" no mesmo lugar: a página não é empurrada para baixo quando chegam */}
        {mode === "heart" && regionOptions.length === 0 && level !== "global" && regionsLoading && (
          <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-hidden px-5 lg:mx-0 lg:justify-end lg:px-0" aria-hidden data-testid="region-options-loading">
            {[96, 120, 84, 108].map((w, i) => <span key={i} className="hc-skeleton h-10 flex-none !rounded-full" style={{ width: w }} />)}
          </div>
        )}
        {mode === "heart" && level !== "global" && regionOptions.length > 1 && (
          <div className="no-scrollbar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 lg:mx-0 lg:justify-end lg:px-0" data-testid="region-options">
            {regionOptions.slice(0, 20).map((r) => {
              const sel = scopeValue === r.name;
              return (
                <button
                  key={r.name}
                  onClick={() => setScope((s) => ({ ...s, [level]: r.name }))}
                  className={cn("h-10 shrink-0 rounded-full border px-4 text-[15px] font-semibold", sel ? "border-white bg-white text-black" : "border-white/[.1] text-hc-text-2")}
                >
                  {r.name}
                  {showNumbers && <span className="opacity-60"> · {fmt(r.votes)}</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Clube consultado (não é o do coração) */}
        {!isViewingHeart && clubName && (
          <div className="mt-4 flex items-center gap-3 text-[15px] text-hc-muted" data-testid="radar-chip">
            <span>{t("ranking.new.highlighting", { club: clubDisplayName(clubName) })}</span>
            <button onClick={() => heartClubName && setClubName(heartClubName)} className="flex items-center gap-1 font-semibold text-hc-orange-text">
              <Heart className="h-3.5 w-3.5 fill-current" aria-hidden /> {t("navbar.back_to_heart")}
            </button>
          </div>
        )}

        <div className="mt-6 flex flex-col gap-5 lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:items-start lg:gap-7">
          {/* LISTA */}
          <section ref={listRef} className={cn(card, "scroll-mt-20 p-4 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:p-5")} data-testid="rank-list">
            <div className="flex items-start justify-between gap-3 px-1">
              <div>
                <h2 className={h2}>{t(`ranking.new.list_${scopeKey}`, { scope: scopeKey === "country" ? countryDisplayName(scopeName) : scopeName })}</h2>
                <p className="text-[15px] text-hc-muted">{shareSubtitle}</p>
              </div>
              {loadingRanking && <Loader2 className="mt-2 h-4 w-4 animate-spin text-hc-muted" />}
            </div>
            {shown.length > 0 && (
              <div className="mt-4 grid grid-cols-2 gap-2.5 px-1" data-testid="rank-share-bar">
                <ShareButton
                  fileName={shareFile}
                  text={`${t("ranking.new.share_text")} · www.votenoseutime.com.br`}
                  label={t("ranking.new.share_img")}
                  sub={t("ranking.new.share_img_sub")}
                  className="flex h-12 w-full justify-center gap-2 border-0 px-2 text-[14px] [&>span]:min-w-[92px] min-[380px]:[&>span]:min-w-[98px] font-bold min-[380px]:text-[15px] max-[359px]:[&>svg]:hidden"
                  card={(ref) => (
                    <RankingShareCard
                      ref={ref}
                      title={listTitle}
                      subtitle={shareSubtitle}
                      top={shown.slice(0, LIST_N).map((_, i) => toShareRow(i))}
                      mine={shownIdx >= LIST_N ? toShareRow(shownIdx) : null}
                      total={shown.length}
                      note={!showNumbers && shownTotal ? t("ranking.share_hint") : null}
                    />
                  )}
                />
                <CopyRankingButton getText={copyRankingText} label={t("ranking.copy.all")} sub={t("ranking.copy.all_sub", { n: shown.length })} className="flex h-12 w-full justify-center gap-2 border-0 px-2 text-[14px] [&>span]:min-w-[92px] min-[380px]:[&>span]:min-w-[98px] font-bold min-[380px]:text-[15px] max-[359px]:[&>svg]:hidden" />
              </div>
            )}
            {/* Coração | Simpatia */}
            <div className="mt-3 flex gap-2 px-1" role="tablist">
              {(["heart", "sympathy"] as const).map((m) => (
                <button
                  key={m}
                  role="tab"
                  aria-selected={mode === m}
                  onClick={() => setMode(m)}
                  data-testid={`tab-${m}`}
                  className={cn("h-10 rounded-full border px-4 text-[15px] font-semibold", mode === m ? "border-white bg-white text-black" : "border-white/[.1] text-hc-text-2")}
                >
                  {m === "heart" ? t("ranking.new.tab_heart") : t("ranking.new.tab_sympathy")}
                </button>
              ))}
            </div>
            {/* Simpatia: todas juntas ou por posição (2º, 3º, 4º e 5º time do coração) */}
            {mode === "sympathy" && sympByPos && (
              <>
                <div className="no-scrollbar -mx-1 mt-2 flex gap-2 overflow-x-auto px-2" role="tablist" data-testid="symp-pos">
                  {[0, 1, 2, 3, 4].map((p) => (
                    <button
                      key={p}
                      role="tab"
                      aria-selected={sympPos === p}
                      onClick={() => setSympPos(p)}
                      data-testid={`symp-pos-${p}`}
                      className={cn("h-9 shrink-0 rounded-full border px-3.5 text-[14px] font-semibold", sympPos === p ? "border-hc-orange bg-hc-orange text-white" : "border-white/[.1] text-hc-text-2")}
                    >
                      {p === 0 ? t("ranking.new.symp_all") : t("ranking.new.symp_pos", { n: p + 1 })}
                    </button>
                  ))}
                </div>
                <p className="mt-2 px-1 text-[14px] text-hc-muted" data-testid="symp-pos-hint">
                  {sympPos === 0 ? t("ranking.new.symp_hint_all") : t("ranking.new.symp_hint_pos", { n: sympPos + 1 })}
                </p>
              </>
            )}
            {showAll && shown.length > LIST_N && (
              <div className="relative mt-3 px-1">
                <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-hc-muted" aria-hidden />
                <input
                  type="search"
                  value={find}
                  onChange={(e) => setFind(e.target.value)}
                  placeholder={t("ranking.new.full_find")}
                  className="h-11 w-full rounded-full border border-white/[.12] bg-hc-surface-2 pl-10 pr-4 text-[16px] text-hc-text placeholder:text-hc-muted focus:border-hc-orange focus:outline-none"
                  data-testid="full-find"
                />
              </div>
            )}
            {shown.length === 0 && !loadingRanking ? (
              <p className="p-6 text-center text-[16px] text-hc-muted">{t("ranking.empty_state")}</p>
            ) : (
              <>
              {/* pódio carregando: guarda o lugar para a página não pular */}
              {shown.length === 0 && <div aria-hidden className="hc-skeleton mt-4 h-[290px] !rounded-card" />}
              {/* PÓDIO dos 3 primeiros (2º · 1º · 3º), o mesmo desenho da imagem de compartilhar */}
              {shown.length > 0 && !searching && (
                <div className="mt-4 flex items-end gap-2 border-b border-white/[.07]" data-testid="rank-podium">
                  {([1, 2, 3] as const).map((place) => <PodiumSpot key={place} onPage place={place} row={shown[place - 1] ? toShareRow(place - 1) : undefined} />)}
                </div>
              )}
              <ul className="mt-3 space-y-1">
                {listBelow.map((r) => renderRow(r, shown.indexOf(r)))}
                {mineHidden && shownRow && <li className="list-none pt-1">{<ul>{renderRow(shownRow, shownIdx)}</ul>}</li>}
                {showAll && findKey && listVisible.length === 0 && (
                  <li className="list-none p-4 text-center text-[15px] text-hc-muted" data-testid="full-none">{t("ranking.new.full_none")}</li>
                )}
              </ul>
              </>
            )}
            {/* Ranking completo: todos os clubes votados, com busca (o time pequeno vê se já tem voto) */}
            {shown.length > LIST_N && (
              <button
                type="button"
                onClick={() => { setShowAll((v) => !v); setFind(""); listRef.current?.scrollIntoView?.({ behavior: "smooth", block: "start" }); }}
                className={cn("hc-press mt-3 flex h-11 w-full items-center justify-center gap-2 rounded-full border text-[15px] font-semibold", showAll ? "border-white bg-white text-black" : "border-hc-orange text-hc-orange-text")}
                data-testid="full-ranking"
                aria-expanded={showAll}
              >
                <Trophy className="h-[18px] w-[18px]" aria-hidden />
                {showAll ? t("ranking.new.see_less") : t("ranking.new.full_btn", { n: shown.length })}
              </button>
            )}
            {shownTotal && <p className="mt-3 px-1 text-[15px] leading-snug text-hc-muted" data-testid="share-note">{t("ranking.share_hint")}</p>}
            <p className="mt-2 px-1 text-[15px] font-semibold text-hc-text-2" data-testid="counting-scope">{t("ranking.new.counting", { scope: level === "global" || mode === "sympathy" ? t("ranking.new.counting_world") : scopeName })}</p>
          </section>

          {/* HERO na cor do clube, com as 3 listras */}
          {clubName && (
            <section
              className="relative overflow-hidden rounded-hero p-6 lg:col-start-1 lg:row-start-1 lg:p-8"
              style={{ background: team.palette.primary, color: team.palette.onPrimary }}
              data-testid="rank-hero"
              aria-label={clubDisplayName(clubName)}
            >
              <TeamStripes palette={team.palette} testId="rank-hero-stripes" className="h-full w-[46%] opacity-90" />
              <div className="relative z-10">
                <div className="flex items-center gap-3">
                  <span className="grid h-[72px] w-[72px] flex-none place-items-center rounded-full shadow-crest" style={{ background: crestPlateBg(team.palette) }}>
                    <ClubLogo src={team.crest || logoFor(clubName) || undefined} alt={clubName} clubName={clubName} className="!h-[72%] !w-[72%] object-contain" />
                  </span>
                  {heroPill && (
                    <span className="flex min-w-0 items-center gap-2 rounded-full px-3.5 py-2 text-[13px] font-bold uppercase leading-tight tracking-[.06em] lg:text-[14px]" style={{ background: "rgba(0,0,0,.22)" }} data-testid="hero-pill">
                      {myRank === 1 && <Crown className="h-4 w-4 flex-none fill-current" aria-hidden />}
                      <span>{heroPill}</span>
                    </span>
                  )}
                </div>
                {!isViewingHeart && <p className="mt-3 font-display text-[22px] font-extrabold uppercase">{clubDisplayName(clubName)}</p>}
                {/* posição ainda carregando: o espaço já fica reservado (a lista abaixo não é empurrada) */}
                {!shownRow && loadingRanking && (
                  <div aria-hidden className="invisible">
                    <p className="mt-5 font-display text-[88px] font-extrabold leading-[.85] lg:text-[104px]">#0</p>
                    <p className="font-display text-[28px] font-extrabold uppercase leading-tight lg:text-[34px]">&nbsp;</p>
                  </div>
                )}
                {shownRow && (
                  <>
                    <p className="mt-5 font-display text-[88px] font-extrabold leading-[.85] lg:text-[104px]" data-testid="hero-pos">#{myRank}</p>
                    <p className="font-display text-[28px] font-extrabold uppercase leading-tight lg:text-[34px]">
                      {t(`ranking.new.rank_${scopeKey}`, { scope: scopeKey === "country" ? countryDisplayName(scopeName) : scopeName })}
                    </p>
                  </>
                )}
                <p className="mt-2 text-[17px] opacity-90 lg:text-[19px]" data-testid="hero-line">{heroLine}</p>
                <span className="sr-only" data-testid="my-share">{myPct ?? ""}</span>
                {shownRow && (
                  <div className="mt-4 flex flex-wrap gap-2">
                    {showNumbers && shownRow.growth_24h > 0 && <span className="rounded-full px-4 py-2 text-[15px] font-semibold" style={{ background: "rgba(0,0,0,.22)" }}>{t("ranking.new.grow_24h", { n: shownRow.growth_24h })}</span>}
                    {showNumbers && shownRow.growth_7d > 0 && <span className="rounded-full px-4 py-2 text-[15px] font-semibold" style={{ background: "rgba(0,0,0,.22)" }}>{t("ranking.new.grow_week", { n: shownRow.growth_7d })}</span>}
                    {weekDelta !== null && weekDelta !== 0 && (
                      <span className="rounded-full px-4 py-2 text-[15px] font-semibold" style={{ background: "rgba(0,0,0,.22)" }} data-testid="hero-week">
                        {weekDelta > 0 ? t("ranking.new.pos_week_up", { n: weekDelta }) : t("ranking.new.pos_week_down", { n: Math.abs(weekDelta) })}
                      </span>
                    )}
                  </div>
                )}
                <button onClick={() => setShareOpen(true)} className="hc-press mt-5 flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-white text-[18px] font-bold text-black" data-testid="rally-btn">
                  <Megaphone className="h-5 w-5" aria-hidden /> {t("ranking.new.rally")}
                </button>
              </div>
            </section>
          )}

          {/* RAIO-X DA TORCIDA (+ censo de bairros no recorte Cidade) */}
          <div className="space-y-5 lg:col-start-3 lg:row-span-2 lg:row-start-1">
            <RaioXTorcida clubName={clubName} clubLabel={clubName ? clubDisplayName(clubName) : undefined} onRally={() => setShareOpen(true)} />

            {/* CENSO DE BAIRROS (recorte Cidade): participação de cada bairro; a quantidade só aparece depois de 10.000 votos */}
            {level === "city" && scopeValue && clubName && mode === "heart" && (
              <section className={cn(card, "p-5 lg:p-6")} data-testid="hood-census">
                <div className="mb-2 flex items-center justify-between gap-3">
                  <h2 className="font-display text-[22px] font-extrabold uppercase leading-tight">{t("ranking.census.title", { club: clubDisplayName(clubName), city: scopeValue })}</h2>
                  {loadingNeighborhoods && <Loader2 className="h-4 w-4 animate-spin" />}
                </div>
                {neighborhoods.length === 0 && !loadingNeighborhoods ? (
                  <p className="py-4 text-[15px] text-hc-muted">{t("ranking.census.empty")}</p>
                ) : (
                  <ul className="max-h-[420px] overflow-y-auto">
                    {neighborhoods.map((n, i) => {
                      const isMine = userVote.bairro && norm(userVote.bairro) === norm(n.neighborhood);
                      const hoodTotal = neighborhoods.reduce((s, x) => s + x.votes, 0);
                      return (
                        <li key={n.neighborhood + i} className={cn("flex items-center gap-3 border-b border-white/[.07] py-3 last:border-0", isMine && "text-hc-orange-text")}>
                          <span className="w-7 text-center font-display text-[18px] font-extrabold text-hc-muted">{i + 1}</span>
                          <p className="min-w-0 flex-1 truncate text-[16px] font-semibold">{n.neighborhood}{isMine ? ` · ${t("ranking.new.your_hood")}` : ""}</p>
                          <p className="text-[16px] font-bold tabular-nums">{showNumbers ? fmt(n.votes) : (percentText(n.votes, hoodTotal) ?? "")}</p>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </section>
            )}
          </div>

          {/* PRÓXIMAS METAS */}
          <section className={cn(card, "order-last p-5 lg:order-none lg:col-start-1 lg:p-6", clubName ? "lg:row-start-2" : "lg:row-start-1")} data-testid="goals">
            <h2 className={h2}>{t("ranking.new.goals_title")}</h2>
            <ul className="mt-2">
              {goalsList.map((g) => (
                <li key={g.key} className="border-b border-white/[.07] last:border-0">
                  <button onClick={g.onClick} className="flex w-full items-center gap-3 py-4 text-left">
                    <span className="min-w-0 flex-1">
                      <span className="block text-[18px] font-semibold leading-snug" data-testid={g.testId}>{g.title}</span>
                      {g.sub && <span className="mt-0.5 block text-[15px] text-hc-muted">{g.sub}</span>}
                    </span>
                    <ChevronRight className="h-5 w-5 flex-none text-hc-text-2" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>

      <ShareTropaModal open={shareOpen} onOpenChange={setShareOpen} refCode={user?.id} />
      <ClubSearchSheet open={searchOpen} onClose={() => setSearchOpen(false)} onPick={(c) => { setClubName(c.name, c.api_id); setSearchOpen(false); }} />
    </div>
  );
};

export default Stats;
