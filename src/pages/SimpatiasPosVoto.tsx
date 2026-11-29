/**
 * [CAMINHO]: src/pages/SimpatiasPosVoto.tsx
 * [MÓDULO]: Tela logo depois do voto principal (/simpatias). O voto no time do coração JÁ está gravado.
 * O torcedor pode escolher até 4 times de simpatia: tocou no time na busca, o voto de simpatia é gravado na hora e
 * é DEFINITIVO (sem remover — a trava antifraude do banco não deixa trocar nem apagar). "Ir para o painel" leva ao
 * Dashboard a qualquer momento, com 0 a 4 simpatias. No teste do Master (simulação) nada é gravado.
 */
import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { Check, Heart, Loader2, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import type { ClubSearchResult } from "@/lib/search-clubs";
import { getSimClub, getSimSympathies, setSimSympathies } from "@/lib/sim-fan";
import { MAX_SYMPATHIES, checkSympathy, loadSympathies, saveSympathy } from "@/lib/sympathy-vote";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { ClubLogo } from "@/components/ClubLogo";

type Slot = { name: string; logo?: string | null };
type NavState = { club?: { name: string; logo?: string | null } } | null;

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
  const heartLogo = navClub?.logo ?? null;

  const [slots, setSlots] = useState<Slot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);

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

  const names = slots.map((s) => s.name);
  const full = names.length >= MAX_SYMPATHIES;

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
    <div className="flex min-h-screen flex-col items-center bg-background px-5 pb-10 pt-10">
      <div className="w-full max-w-md">
        {/* Voto principal já gravado */}
        <div className="mb-8 flex items-center gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4" data-testid="heart-vote-ok">
          <ClubLogo src={heartLogo} alt={heartName} clubName={heartName} size="md" />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-xs font-bold uppercase text-emerald-400">
              <Check className="h-4 w-4" /> {t("sympathy_page.heart_ok")}
            </p>
            <p className="truncate text-lg font-black uppercase italic">{heartName}</p>
          </div>
        </div>

        <div className="mb-5 text-center">
          <Heart className="mx-auto mb-2 h-7 w-7 text-primary" />
          <h1 className="text-2xl font-black italic uppercase leading-tight">{t("sympathy_page.title")}</h1>
          <p className="mt-2 text-sm text-white/60">{t("sympathy_page.sub")}</p>
          <p className="mt-1 text-xs text-white/40">{t("sympathy_page.final")}</p>
        </div>

        {/* 4 vagas */}
        <div className="mb-5 grid grid-cols-2 gap-3" data-testid="sympathy-slots">
          {Array.from({ length: MAX_SYMPATHIES }).map((_, i) => {
            const s = slots[i];
            return s ? (
              <div key={i} className="flex items-center gap-2 rounded-xl border border-primary/60 bg-card p-3">
                <ClubLogo src={s.logo} alt={s.name} clubName={s.name} size="sm" />
                <span className="min-w-0 flex-1 truncate text-sm font-bold uppercase italic">{s.name}</span>
                <Check className="h-4 w-4 shrink-0 text-emerald-400" />
              </div>
            ) : (
              <div key={i} className="flex items-center justify-center rounded-xl border border-dashed border-white/20 p-3 text-xs text-white/40">
                {t("sympathy_page.free_slot")}
              </div>
            );
          })}
        </div>

        {/* Busca */}
        {!full && (
          <div className="relative mb-8">
            <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-primary opacity-60" />
            <Input
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              onFocus={() => search.setOpen(true)}
              onBlur={() => setTimeout(() => search.setOpen(false), 200)}
              placeholder={t("sympathy_card.placeholder")}
              disabled={saving}
              className="h-12 rounded-xl border-white/10 bg-card pl-11"
            />
            {saving && <Loader2 className="absolute right-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary" />}
            <ResultsList results={search.results} loading={search.loading} open={search.open && search.query.trim().length >= 3} onPick={pick} />
          </div>
        )}

        <Button onClick={goDashboard} disabled={saving} className="h-12 w-full rounded-xl text-base font-black uppercase italic" data-testid="go-dashboard">
          {t("sympathy_page.go_dashboard")}
        </Button>
      </div>
    </div>
  );
};

export default SimpatiasPosVoto;
