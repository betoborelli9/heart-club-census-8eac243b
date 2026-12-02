/**
 * [CAMINHO]: src/pages/SimpatiasPosVoto.tsx
 * [MÓDULO]: Tela logo depois do voto principal (/simpatias) — visual novo. O voto no time do coração JÁ está gravado.
 * O torcedor pode escolher até 4 times de simpatia: tocou no time (nos "Mais escolhidos" ou na busca), o voto de simpatia é
 * gravado na hora e é DEFINITIVO (sem remover — a trava antifraude do banco não deixa trocar nem apagar). "Ir para o meu painel"
 * (ou "Pular") leva ao Dashboard a qualquer momento, com 0 a 4 simpatias. No teste do Master (simulação) nada é gravado.
 * A página usa as cores do time do coração (faixa do topo, retângulo "Voto registrado", botão). Nunca aparece o time do coração
 * entre os "Mais escolhidos".
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Loader2, Plus, Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { supabase } from "@/integrations/supabase/client";
import { mapCacheRow, type ClubSearchResult } from "@/lib/search-clubs";
import { getSimClub, getSimSympathies, setSimSympathies } from "@/lib/sim-fan";
import { MAX_SYMPATHIES, checkSympathy, loadSympathies, normClubName, saveSympathy } from "@/lib/sympathy-vote";
import { entryAccent } from "@/lib/entry-accent";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { POPULAR_CLUBS } from "@/components/entrar/PopularClubs";
import { ClubLogo } from "@/components/ClubLogo";
import logo from "@/assets/logo-384.png";

type Slot = { name: string; logo?: string | null };
type NavState = { club?: { name: string; logo?: string | null } } | null;
type HeartRow = { nome: string; nome_curto?: string | null; mascote?: string | null; escudo_url?: string | null; cor_primaria?: string | null; cor_secundaria?: string | null; cor_terciaria?: string | null };

/** Nomes dos clubes mais escolhidos como simpatia (a função do banco devolve também a quantidade; aqui só os NOMES importam). */
async function mostChosenNames(): Promise<string[]> {
  const out: string[] = [];
  try {
    const { data, error } = await (supabase as any).rpc("get_sympathy_ranking", { p_limit: 12 });
    if (!error && Array.isArray(data)) for (const r of data) if (r && typeof r.club === "string" && r.club.trim()) out.push(r.club.trim());
  } catch {
    /* usa só a lista de reserva */
  }
  for (const p of POPULAR_CLUBS) if (!out.some((n) => normClubName(n) === normClubName(p.nome))) out.push(p.nome); // reserva: completa quando o censo ainda tem poucas simpatias
  return out.slice(0, 14);
}

const SimpatiasPosVoto = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslationApp();
  const { toast } = useToast();
  const { user, isAuthReady, isLoading, isAuthenticated, hasVoted, simActive } = useUser();
  const viewed = useViewedClubOptional();
  const search = useClubSearch();

  const navClub = (location.state as NavState)?.club ?? null;
  const heartName = navClub?.name ?? (simActive ? getSimClub() : null) ?? viewed?.heartClubName ?? null;

  const [slots, setSlots] = useState<Slot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [heartRow, setHeartRow] = useState<HeartRow | null>(null);
  const [suggestions, setSuggestions] = useState<ClubSearchResult[]>([]);

  const goDashboard = () => navigate("/dashboard", { replace: true });

  // Porteiro: só para quem está logado e já votou (ou o Master no teste).
  useEffect(() => {
    if (!isAuthReady || isLoading) return;
    if (!isAuthenticated) {
      navigate("/entrar", { replace: true });
      return;
    }
    // chegou direto do voto (com o clube na navegação): fica mesmo que o "já votou" ainda não tenha atualizado
    if (!simActive && !hasVoted && !navClub) navigate("/entrar", { replace: true });
  }, [isAuthReady, isLoading, isAuthenticated, hasVoted, simActive, navClub, navigate]);

  // Simpatias que já estão gravadas (ex.: voltou a esta tela).
  useEffect(() => {
    if (!user || loaded) return;
    if (simActive) {
      setSlots(getSimSympathies().map((name) => ({ name })));
      setLoaded(true);
      return;
    }
    void loadSympathies(user.id).then((names) => {
      setSlots(names.map((name) => ({ name })));
      setLoaded(true);
    });
  }, [user, simActive, loaded]);

  // Cores, apelido e escudo do time do coração (do cadastro de clubes).
  useEffect(() => {
    if (!heartName) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await (supabase as any)
          .from("clubes_cache")
          .select("nome, nome_curto, mascote, escudo_url, cor_primaria, cor_secundaria, cor_terciaria")
          .eq("nome", heartName)
          .limit(1);
        if (!off && Array.isArray(data) && data[0]) setHeartRow(data[0] as HeartRow);
      } catch {
        /* sem cores: usa o laranja do Heart Club */
      }
    })();
    return () => {
      off = true;
    };
  }, [heartName]);

  // "Mais escolhidos": os clubes mais escolhidos como simpatia no censo (sem números), prontos para tocar.
  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const names = await mostChosenNames();
        const { data, error } = await supabase.from("clubes_cache").select("*").in("nome", names);
        if (error || !Array.isArray(data)) return;
        const list: ClubSearchResult[] = [];
        for (const nome of names) {
          const rows = data.filter((r: any) => r?.nome === nome);
          const row = rows.find((r: any) => r.api_id) ?? rows[0];
          if (row) list.push(mapCacheRow(row));
        }
        if (!off) setSuggestions(list);
      } catch {
        /* sem a fileira: a busca continua */
      }
    })();
    return () => {
      off = true;
    };
  }, []);

  const names = slots.map((s) => s.name);
  const full = names.length >= MAX_SYMPATHIES;
  const left = MAX_SYMPATHIES - names.length;
  const accent = entryAccent(heartRow);
  const nickname = (heartRow?.mascote && heartRow.mascote.trim()) || heartName || "";
  const heartLogo = navClub?.logo || heartRow?.escudo_url || null;

  // nunca o time do coração do próprio torcedor, nem um que já foi escolhido
  const visibleSuggestions = useMemo(
    () => suggestions.filter((c) => normClubName(c.name) !== normClubName(heartName) && !names.some((n) => normClubName(n) === normClubName(c.name))).slice(0, 4),
    [suggestions, heartName, names],
  );

  const pick = async (club: ClubSearchResult) => {
    search.reset();
    if (saving || !user) return;
    const check = checkSympathy(club, heartName, names);
    if (check === "invalid") return;
    if (check === "is_heart") {
      toast({ variant: "destructive", title: t("sympathy_page.is_heart") });
      return;
    }
    if (check === "already") {
      toast({ title: t("sympathy_card.already") });
      return;
    }
    if (check === "full") {
      toast({ title: t("sympathy_page.full") });
      return;
    }
    setSaving(true);
    try {
      if (simActive) {
        setSimSympathies([...names, club.name]);
        setSlots([...slots, { name: club.name, logo: club.logo }]);
      } else {
        const saved = await saveSympathy(user.id, club);
        setSlots(saved.map((name) => slots.find((s) => s.name === name) ?? { name, logo: name === club.name ? club.logo : null }));
      }
      toast({ title: t("sympathy_card.saved", { club: club.name }) });
    } catch (err) {
      console.error("[SIMPATIAS] não salvou", err);
      toast({ variant: "destructive", title: t("sympathy_card.error") });
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthReady || isLoading || !loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full bg-background text-white">
      {/* faixa fina no topo: as cores do time do coração */}
      <div className="flex h-[6px] w-full" data-testid="simpatias-strip">
        {accent.strip.map((c, i) => (
          <span key={i} className="flex-1" style={{ backgroundColor: c }} />
        ))}
      </div>
      {/* cabeçalho preto: logo + Pular */}
      <header className="flex w-full items-center justify-between border-b border-white/10 bg-black px-4 py-2">
        <img src={logo} alt="Heart Club" className="h-12 w-12 object-contain mix-blend-screen" />
        <button type="button" onClick={goDashboard} disabled={saving} className="text-base font-bold text-white/90 hover:text-white" data-testid="simpatias-skip">
          {t("sympathy_page.skip")} ›
        </button>
      </header>

      <div className="mx-auto w-full max-w-md space-y-6 px-4 pb-10 pt-5">
        {/* Voto registrado (retângulo meio transparente na cor do time) */}
        <div
          className="flex items-center gap-4 rounded-3xl border p-4"
          style={{ borderColor: accent.main, backgroundColor: `${accent.main}22` }}
          data-testid="heart-vote-ok"
        >
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: accent.main }}>
            <Check className="h-7 w-7" strokeWidth={4} />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xl font-black leading-tight">{t("sympathy_page.registered_title")}</p>
            <p className="text-base text-white/80">{t("sympathy_page.registered_sub", { club: nickname })}</p>
          </div>
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white">
            <ClubLogo src={heartLogo} alt={heartName} clubName={heartName} size="md" />
          </span>
        </div>

        <div className="space-y-2">
          <h1 className="text-3xl font-black not-italic uppercase tracking-tighter">{t("sympathy_page.title")}</h1>
          <p className="text-base text-white/70">{t("sympathy_page.sub")}</p>
          <p className="text-sm font-semibold text-orange-300" data-testid="simpatias-aviso">
            {full ? t("sympathy_page.all_chosen") : left === 1 ? t("sympathy_page.warn_one") : t("sympathy_page.warn_many", { count: left })}
          </p>
        </div>

        {/* 4 vagas lado a lado */}
        <div className="grid grid-cols-4 gap-2" data-testid="sympathy-slots">
          {Array.from({ length: MAX_SYMPATHIES }).map((_, i) => {
            const s = slots[i];
            return s ? (
              <div key={i} className="relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border-2 border-white/80 bg-card px-1 py-2.5" data-testid="sympathy-slot-filled">
                <span className="absolute right-1 top-1 flex h-5 w-5 items-center justify-center rounded-full bg-white text-black">
                  <Check className="h-3 w-3" strokeWidth={4} />
                </span>
                <ClubLogo src={s.logo} alt={s.name} clubName={s.name} size="md" />
                <span className="w-full truncate text-center text-[12px] font-bold">{s.name}</span>
              </div>
            ) : (
              <div key={i} className="flex min-w-0 flex-col items-center justify-center gap-1 rounded-2xl border border-dashed border-white/25 px-1 py-4 text-white/40" data-testid="sympathy-slot-free">
                <Plus className="h-5 w-5" />
                <span className="text-[11px]">{t("sympathy_page.free_slot")}</span>
              </div>
            );
          })}
        </div>

        {/* Mais escolhidos (some quando as 4 vagas estão preenchidas) */}
        {!full && visibleSuggestions.length > 0 && (
          <div className="space-y-2" data-testid="simpatias-mais-escolhidos">
            <p className="text-xs font-bold uppercase tracking-wider text-white/60">{t("sympathy_page.most_chosen")}</p>
            <div className="grid grid-cols-4 gap-2">
              {visibleSuggestions.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => void pick(c)}
                  disabled={saving}
                  data-testid="simpatias-sugestao"
                  className="relative flex min-w-0 flex-col items-center gap-1 rounded-2xl border border-white/10 bg-card px-1 py-2.5 transition active:scale-95 disabled:opacity-60"
                >
                  <Plus className="absolute right-1.5 top-1.5 h-3.5 w-3.5 text-white/50" />
                  <ClubLogo src={c.logo} alt={c.name} size="md" />
                  <span className="w-full truncate text-center text-[12px] font-bold">{c.shortName && c.shortName.length > 3 ? c.shortName : c.name}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Busca (some quando as 4 vagas estão preenchidas) */}
        {!full && (
          <div className="relative">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/50" />
            <Input
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              onFocus={() => search.setOpen(true)}
              onBlur={() => setTimeout(() => search.setOpen(false), 200)}
              placeholder={t("sympathy_page.search_placeholder")}
              disabled={saving}
              className="h-14 rounded-2xl border-white/10 bg-card pl-11 text-base"
            />
            {saving && <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin" style={{ color: accent.main }} />}
            <ResultsList results={search.results} loading={search.loading} open={search.open && search.query.trim().length >= 3} onPick={pick} />
          </div>
        )}

        <button
          type="button"
          onClick={goDashboard}
          disabled={saving}
          className="h-14 w-full rounded-2xl text-lg font-black text-white transition active:scale-[0.98] disabled:opacity-60"
          style={{ backgroundColor: accent.main }}
          data-testid="go-dashboard"
        >
          {t("sympathy_page.go_dashboard")}
        </button>
      </div>
    </div>
  );
};

export default SimpatiasPosVoto;
