/**
 * [CAMINHO]: src/pages/SimpatiasPosVoto.tsx
 * [MÓDULO]: Tela logo depois do voto principal (/simpatias) — visual novo. O voto no time do coração JÁ está gravado.
 * O torcedor pode escolher até 4 times de simpatia: tocou no time (nos "Mais escolhidos" ou na busca), o voto de simpatia é
 * gravado na hora e é DEFINITIVO (sem remover — a trava antifraude do banco não deixa trocar nem apagar). "Ir para o meu painel"
 * (ou "Pular") leva ao Dashboard a qualquer momento, com 0 a 4 simpatias. No teste do Master (simulação) nada é gravado.
 * Design novo (mockup aprovado, tela 03): "Passo 3 de 3" + "Pular", card "Voto registrado!" na cor predominante do time do
 * coração (nunca verde no Vila Nova — a cor vem do cadastro do clube), 4 vagas iguais, busca e "Sugestões" com "+ Adicionar".
 * Como cada escolha é definitiva, "Adicionar" pede uma confirmação curta antes de gravar.
 * Nunca aparece o time do coração entre as sugestões.
 */
import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertCircle, Check, ChevronRight, Loader2, Plus, Search } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { StepIndicator } from "@/components/hc/StepIndicator";
import { clubDisplayName, placeDisplay } from "@/lib/display-names";
import { censusStatus } from "@/lib/profile-completion";
import { useUser } from "@/contexts/UserContext";
import { useViewedClubOptional } from "@/contexts/ViewedClubContext";
import { useToast } from "@/hooks/use-toast";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { supabase } from "@/integrations/supabase/client";
import { mapCacheRow, type ClubSearchResult } from "@/lib/search-clubs";
import { getSimClub, getSimSympathies, setSimSympathies } from "@/lib/sim-fan";
import { MAX_SYMPATHIES, checkSympathy, loadSympathies, normClubName, saveSympathy } from "@/lib/sympathy-vote";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { POPULAR_CLUBS } from "@/components/entrar/PopularClubs";
import { ClubLogo } from "@/components/ClubLogo";
import { entryAccent } from "@/lib/entry-accent";
import { textOn } from "@/lib/team-palette";
import logo from "@/assets/logo-384.png";

type Slot = { name: string; logo?: string | null };
type NavState = { club?: { name: string; logo?: string | null } } | null;
type HeartRow = { nome: string; nome_curto?: string | null; apelido?: string | null; mascote?: string | null; escudo_url?: string | null; cor_primaria?: string | null; cor_secundaria?: string | null; cor_terciaria?: string | null };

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

/** Tom claro da cor do time para o subtítulo do card "Voto registrado!": 25% da cor + 75% branco — continua na família da
 *  cor do clube, mas lê bem sobre o fundo escuro tingido dela (a cor pura, ex.: verde escuro do Goiás, sumiria no fundo). */
function paleTint(hex: string): string {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v: number) => Math.round(v * 0.25 + 255 * 0.75);
  const r = ch((n >> 16) & 255), g = ch((n >> 8) & 255), b = ch(n & 255);
  return `#${((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1).toUpperCase()}`;
}

const SimpatiasPosVoto = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { t } = useTranslationApp();
  const { toast } = useToast();
  const { user, profile, isAuthReady, isLoading, isAuthenticated, hasVoted, simActive } = useUser();
  const viewed = useViewedClubOptional();
  const search = useClubSearch();

  const navClub = (location.state as NavState)?.club ?? null;
  const heartName = navClub?.name ?? (simActive ? getSimClub() : null) ?? viewed?.heartClubName ?? null;

  const [slots, setSlots] = useState<Slot[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [saving, setSaving] = useState(false);
  const [heartRow, setHeartRow] = useState<HeartRow | null>(null);
  const [suggestions, setSuggestions] = useState<ClubSearchResult[]>([]);
  const [confirming, setConfirming] = useState<ClubSearchResult | null>(null); // "Adicionar o X como simpatia? Não dá para desfazer."

  // Logo depois do voto, quem ainda deve respostas do censo passa por "Complete o seu censo" (tudo pode ser pulado).
  // Quem só veio acrescentar uma simpatia pelo Início volta direto para o Início.
  const toCensus = !!navClub && !!profile && !censusStatus(profile).complete;
  const goDashboard = () =>
    toCensus
      ? navigate("/completar-perfil", { replace: true, state: { club: { name: navClub!.name } } })
      : navigate("/dashboard", { replace: true });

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
          .select("nome, nome_curto, apelido, escudo_url, cor_primaria, cor_secundaria, cor_terciaria")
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
  const nickname = (heartRow?.apelido && heartRow.apelido.trim()) || clubDisplayName(heartName);
  const heartLogo = navClub?.logo || heartRow?.escudo_url || null;
  // Cor predominante do time do coração para o card "Voto registrado!" (do cadastro do clube; cor que não aparece no
  // escuro — quase branca/preta — cai para a próxima cor visível e, sem nenhuma, para o laranja do Heart Club).
  const heartColor = entryAccent(heartRow).main;

  // nunca o time do coração do próprio torcedor, nem um que já foi escolhido
  const visibleSuggestions = useMemo(
    () => suggestions.filter((c) => normClubName(c.name) !== normClubName(heartName) && !names.some((n) => normClubName(n) === normClubName(c.name))).slice(0, 4),
    [suggestions, heartName, names],
  );

  // Tocar em "Adicionar" (ou num resultado da busca): confere a regra e pede confirmação; só grava no "Adicionar" do aviso.
  const pick = (club: ClubSearchResult) => {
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
    setConfirming(club);
  };

  const save = async (club: ClubSearchResult) => {
    setConfirming(null);
    if (saving || !user) return;
    setSaving(true);
    try {
      if (simActive) {
        setSimSympathies([...names, club.name]);
        setSlots([...slots, { name: club.name, logo: club.logo }]);
      } else {
        const saved = await saveSympathy(user.id, club);
        setSlots(saved.map((name) => slots.find((s) => s.name === name) ?? { name, logo: name === club.name ? club.logo : null }));
      }
    } catch (err) {
      console.error("[SIMPATIAS] não salvou", err);
      toast({ variant: "destructive", title: t("sympathy_card.error") });
    } finally {
      setSaving(false);
    }
  };

  if (!isAuthReady || isLoading || !loaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-hc-bg">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const warning = full ? t("sympathy_page.all_chosen") : left === 1 ? t("sympathy_page.warn_one") : t("sympathy_page.warn_many", { count: left });
  const goButton = (extra: string, testId: string) => (
    <button
      type="button"
      onClick={goDashboard}
      disabled={saving}
      className={`hc-press flex h-14 items-center justify-center gap-2 rounded-full bg-hc-orange text-base font-bold text-hc-on-orange disabled:opacity-60 ${extra}`}
      data-testid={testId}
    >
      {t(toCensus ? "censo.continue" : "sympathy_page.go_dashboard")}
      <ChevronRight className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />
    </button>
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-hidden bg-hc-bg text-hc-text">
      <header className="mx-auto flex max-w-container items-center justify-between px-5 pt-5 lg:px-8">
        <div className="flex items-center gap-4">
          <img src={logo} alt="Heart Club" className="hidden h-12 w-12 object-contain mix-blend-screen lg:block" />
          <StepIndicator step={3} />
        </div>
        <button type="button" onClick={goDashboard} disabled={saving} className="text-[15px] font-semibold text-hc-orange-text hover:text-[#FFA266]" data-testid="simpatias-skip">
          {t("sympathy_page.skip")}
        </button>
      </header>

      <main className="mx-auto max-w-container px-5 pb-[130px] pt-5 lg:px-8 lg:pb-0">
        {/* Voto registrado! */}
        <div
          className="flex items-center gap-3.5 rounded-tile border px-4 py-3.5 lg:max-w-[620px]"
          style={{ borderColor: `${heartColor}59`, backgroundColor: `${heartColor}22` }}
          data-testid="heart-vote-ok"
          role="status"
        >
          <span className="grid h-9 w-9 flex-none place-items-center rounded-full" style={{ backgroundColor: heartColor, color: textOn(heartColor) }}>
            <Check className="h-5 w-5" strokeWidth={3} aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="font-bold">{t("sympathy_page.registered_title")}</div>
            <div className="text-sm" style={{ color: paleTint(heartColor) }}>{t("sympathy_page.registered_sub", { club: nickname })}</div>
          </div>
          <span className="grid h-10 w-10 flex-none place-items-center rounded-full bg-white/[.06] p-[5px]">
            <ClubLogo src={heartLogo} alt={heartName ?? ""} clubName={heartName ?? undefined} size="sm" className="h-full w-full sm:h-full sm:w-full" />
          </span>
        </div>

        <div className="lg:mt-8 lg:flex lg:flex-wrap lg:gap-10">
          <section className="min-w-0 lg:flex-[1_1_460px]">
            <h1 className="mt-7 font-display text-[40px] font-extrabold uppercase leading-[.95] lg:mt-0 lg:text-[72px] lg:leading-[.9]">{t("sympathy_page.title")}</h1>
            <p className="mt-2.5 text-base text-hc-text-3 lg:hidden">{t("sympathy_page.sub")}</p>
            <p className="mt-3.5 hidden max-w-[520px] text-lg text-hc-text-3 lg:block">{t("sympathy_page.sub_desktop")}</p>
            <p className="mt-3 flex items-start gap-2 text-sm text-[#FDBA74]" data-testid="simpatias-aviso">
              <AlertCircle className="mt-0.5 h-4 w-4 flex-none" strokeWidth={2} aria-hidden />
              {warning}
            </p>

            {/* 4 vagas do mesmo tamanho */}
            <div className="mt-5 flex gap-2 lg:mt-7" data-testid="sympathy-slots">
              {Array.from({ length: MAX_SYMPATHIES }).map((_, i) => {
                const s = slots[i];
                return s ? (
                  <div
                    key={i}
                    className="relative flex h-[108px] min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-tile border-[1.5px] border-hc-orange bg-hc-surface px-1 lg:h-[116px]"
                    data-testid="sympathy-slot-filled"
                  >
                    <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white/[.06] p-1.5 lg:h-[52px] lg:w-[52px] lg:p-[7px]">
                      <ClubLogo src={s.logo} alt={s.name} clubName={s.name} size="md" className="h-full w-full sm:h-full sm:w-full" />
                    </span>
                    <span className="w-full truncate px-1 text-center text-[13px] font-semibold">{clubDisplayName(s.name)}</span>
                    <span className="absolute right-1.5 top-1.5 grid h-5 w-5 place-items-center rounded-full bg-hc-orange text-hc-bg">
                      <Check className="h-3 w-3" strokeWidth={3} aria-hidden />
                    </span>
                  </div>
                ) : (
                  <div
                    key={i}
                    className="flex h-[108px] min-w-0 flex-1 flex-col items-center justify-center gap-2 rounded-tile border-[1.5px] border-dashed border-hc-dashed text-hc-faint lg:h-[116px]"
                    data-testid="sympathy-slot-free"
                  >
                    <span className="grid h-11 w-11 place-items-center rounded-full bg-hc-surface-2 font-display text-lg font-extrabold lg:h-[52px] lg:w-[52px]">{i + 1}</span>
                    <span className="text-[13px]">{t("sympathy_page.free_slot")}</span>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 hidden flex-wrap gap-3 lg:flex">
              {goButton("px-7", "go-dashboard-desktop")}
              <button
                type="button"
                onClick={goDashboard}
                disabled={saving}
                className="hc-press flex h-14 items-center rounded-full border border-white/[.16] px-6 font-semibold text-hc-text"
              >
                {t("sympathy_page.skip_desktop")}
              </button>
            </div>
          </section>

          {/* Busca + Sugestões (somem quando as 4 vagas estão preenchidas) */}
          {!full && (
            <section className="mt-6 min-w-0 self-start lg:mt-0 lg:flex-[1_1_420px] lg:rounded-hero lg:border lg:border-white/[.07] lg:bg-hc-surface lg:p-7">
              <div className="relative">
                <label className="flex h-14 items-center gap-3 rounded-input-lg border border-white/10 bg-hc-surface px-[18px] text-hc-muted">
                  <Search className="h-5 w-5 flex-none" strokeWidth={1.8} aria-hidden />
                  <input
                    value={search.query}
                    onChange={(e) => search.setQuery(e.target.value)}
                    onFocus={() => search.setOpen(true)}
                    onBlur={() => setTimeout(() => search.setOpen(false), 200)}
                    placeholder={t("sympathy_page.search_placeholder")}
                    aria-label={t("sympathy_page.search_placeholder")}
                    disabled={saving}
                    className="min-w-0 flex-1 bg-transparent text-base text-hc-text outline-none placeholder:text-hc-muted"
                  />
                  {saving && <Loader2 className="h-4 w-4 animate-spin text-hc-orange" />}
                </label>
                <ResultsList results={search.results} loading={search.loading} open={search.open && search.query.trim().length >= 3} onPick={pick} />
              </div>

              {visibleSuggestions.length > 0 && (
                <div data-testid="simpatias-mais-escolhidos">
                  <p className="mb-1 mt-5 text-[13px] font-semibold uppercase tracking-[.04em] text-hc-muted">{t("sympathy_page.most_chosen")}</p>
                  {visibleSuggestions.map((c) => {
                    const label = clubDisplayName(c.shortName && c.shortName.length > 3 ? c.shortName : c.name);
                    return (
                      <div key={c.id} className="flex items-center gap-3.5 border-b border-white/[.07] py-3" data-testid="simpatias-sugestao-row">
                        <span className="grid h-11 w-11 flex-none place-items-center rounded-full bg-white/[.06] p-1.5">
                          <ClubLogo src={c.logo} alt={label} clubName={c.name} size="md" className="h-full w-full sm:h-full sm:w-full" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="truncate font-semibold" data-testid="simpatias-sugestao-nome">{label}</div>
                          {c.location && <div className="truncate text-[13px] text-hc-muted">{placeDisplay(c.location)}</div>}
                        </div>
                        <button
                          type="button"
                          onClick={() => pick(c)}
                          disabled={saving}
                          aria-label={t("sympathy_page.add_aria", { club: label })}
                          data-testid="simpatias-sugestao"
                          className="hc-press flex h-10 flex-none items-center gap-1.5 rounded-full bg-hc-surface-3 px-4 text-sm font-semibold disabled:opacity-60"
                        >
                          <Plus className="h-4 w-4" strokeWidth={2} aria-hidden />
                          {t("sympathy_page.add")}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          )}
        </div>
      </main>
      <footer className="mx-auto mt-12 hidden max-w-container px-8 pb-8 pt-6 text-sm text-hc-faint lg:block">Heart Club © {new Date().getFullYear()}</footer>

      {/* barra de ação fixa (celular) */}
      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/[.07] bg-hc-bg px-5 pt-4 lg:hidden" style={{ paddingBottom: "calc(24px + env(safe-area-inset-bottom))" }}>
        {goButton("w-full", "go-dashboard")}
      </div>

      {/* Confirmação: a escolha é definitiva */}
      <AlertDialog open={!!confirming} onOpenChange={(o) => !o && setConfirming(null)}>
        <AlertDialogContent className="rounded-card border-white/[.07] bg-hc-surface text-hc-text" data-testid="simpatias-confirm">
          <AlertDialogHeader>
            <AlertDialogTitle className="font-display text-2xl font-extrabold uppercase leading-none">
              {t("sympathy_page.confirm_title", { club: clubDisplayName(confirming?.name) })}
            </AlertDialogTitle>
            <AlertDialogDescription className="text-[15px] text-hc-text-3">{t("sympathy_page.confirm_desc")}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="gap-2">
            <AlertDialogCancel className="h-12 rounded-full border-white/[.16] bg-transparent text-hc-text hover:bg-hc-surface-2 hover:text-hc-text">
              {t("sympathy_page.confirm_cancel")}
            </AlertDialogCancel>
            <AlertDialogAction
              onClick={() => confirming && void save(confirming)}
              className="h-12 rounded-full bg-hc-orange font-bold text-hc-on-orange hover:bg-hc-orange/90"
              data-testid="simpatias-confirm-ok"
            >
              {t("sympathy_page.confirm_ok")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default SimpatiasPosVoto;
