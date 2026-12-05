/**
 * [CAMINHO]: src/pages/Noticias.tsx
 * [MÓDULO]: NOTÍCIAS (visual novo, receita "tela nova" do LEIA-PRIMEIRO; antes tinha o cabeçalho antigo duplicado). Seletor: time do coração em destaque + até 4 simpatias (só o escudo). Tocou, a página mostra as
 * notícias daquele time e assume a cor dele. Busca: "Notícias de qualquer clube do mundo". 1 notícia em destaque + lista; cada uma
 * abre no site de origem. Fonte: o mesmo servidor de notícias do Painel (RSS por clube, com a leitura que não confunde clubes de
 * mesmo nome). Só título, fonte e link — nunca texto nem foto das matérias.
 */
import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { keepMenuInView } from "@/lib/keep-menu-in-view";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { useMySympathies } from "@/hooks/useMySympathies";
import { ClubSelectorRow } from "@/components/ClubSelectorRow";
import { ResultsList, useClubSearch } from "@/components/entrar/ClubSearchBox";
import type { ClubSearchResult } from "@/lib/search-clubs";
import { clubDisplayName } from "@/lib/display-names";
import { ArrowLeft, Search } from "lucide-react";
import NewsFeedCards from "@/components/dashboard/NewsFeedCards";

type Meta = { apiId: string | null; cidade: string | null; pais: string | null; nomeCurto: string | null };

export default function Noticias() {
  const { t } = useTranslationApp();
  const navigate = useNavigate();
  const { isAuthenticated, isAuthReady } = useUser() as any;
  const { heartClubName, viewedClubName, setViewedClubName } = useViewedClub();
  const sympathies = useMySympathies();
  // ?clube= vem do Início ("ver mais notícias" do time que estava na tela, inclusive simpatia). Sem ele: o clube em
  // consulta ou o do coração. Trocar de clube aqui (chips ou busca) tira o ?clube= e segue a escolha nova.
  const [params, setParams] = useSearchParams();
  const fromLink = params.get("clube")?.trim() || "";
  const club = fromLink || viewedClubName || heartClubName || "";
  const choose = (name: string, apiId: number | null) => {
    setViewedClubName(name, apiId);
    if (fromLink) setParams({}, { replace: true });
    // trocar de time aqui não sobe a página (mesmo padrão das abas do Clube)
    keepMenuInView(document.querySelector('[data-testid="news-club-row"]'));
  };
  const team = useTeamPalette(club);
  const [meta, setMeta] = useState<Meta | null>(null);
  // só busca as notícias depois de saber a cidade/país do clube (evita buscar duas vezes e confundir clubes de mesmo nome)
  const [metaFor, setMetaFor] = useState("");

  useEffect(() => {
    if (isAuthReady && !isAuthenticated) navigate("/login", { replace: true });
  }, [isAuthReady, isAuthenticated, navigate]);

  useEffect(() => {
    if (!club) {
      setMeta(null);
      setMetaFor("");
      return;
    }
    let off = false;
    void (async () => {
      try {
        const { data } = await supabase.from("clubes_cache").select("api_id, cidade, pais, nome_curto").ilike("nome", club).maybeSingle();
        if (off) return;
        setMetaFor(club);
        setMeta(data ? { apiId: data.api_id ?? null, cidade: data.cidade ?? null, pais: data.pais ?? null, nomeCurto: data.nome_curto ?? null } : null);
      } catch {
        if (off) return;
        setMetaFor(club);
        setMeta(null);
      }
    })();
    return () => {
      off = true;
    };
  }, [club]);

  const search = useClubSearch();
  const pickSearch = (c: ClubSearchResult) => {
    choose(c.name, c.api_id ?? null);
    search.reset();
  };
  const label = team.nickname || clubDisplayName(club);

  return (
    <div className="min-h-screen overflow-x-clip bg-hc-bg text-hc-text" data-testid="noticias-page">
      <main className="mx-auto max-w-container px-5 pt-5 lg:px-8 lg:pt-14">
        {/* Topo: voltar + título + frase; no computador a busca fica à direita */}
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="flex items-start gap-3">
            <button
              type="button"
              onClick={() => (window.history.length > 1 ? navigate(-1) : navigate("/dashboard"))}
              className="hc-press mt-0.5 grid h-11 w-11 flex-none place-items-center rounded-full bg-hc-surface-2 lg:mt-3 lg:h-12 lg:w-12"
              aria-label={t("noticias.back")}
              data-testid="noticias-back"
            >
              <ArrowLeft className="h-5 w-5" aria-hidden />
            </button>
            <div className="min-w-0">
              <h1 className="font-display text-[40px] font-extrabold uppercase leading-none lg:text-[64px]">{t("noticias.title")}</h1>
              <p className="mt-1.5 text-[15px] text-hc-muted lg:text-[17px]">{club ? t("noticias.subtitle", { club: label }) : t("noticias.pick")}</p>
            </div>
          </div>
          <div className="relative lg:w-[380px]" data-testid="noticias-search">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-[18px] w-[18px] -translate-y-1/2 text-hc-muted" aria-hidden />
            <input
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              placeholder={t("noticias.search")}
              aria-label={t("noticias.search")}
              className="h-[52px] w-full rounded-full border border-white/[.08] bg-hc-surface pl-11 pr-4 text-[16px] text-hc-text placeholder:text-hc-muted focus:border-hc-orange focus:outline-none"
              data-testid="search"
            />
            <ResultsList results={search.results} loading={search.loading} open={search.open} onPick={pickSearch} />
          </div>
        </div>

        {/* Coração + simpatias: tocou, a página mostra aquele time */}
        <div className="mt-5 lg:mt-8" data-testid="news-club-row">
          <ClubSelectorRow
            heartName={heartClubName}
            sympathies={sympathies}
            selected={club}
            accent={team.palette.accent}
            onSelect={(name, apiId) => choose(name, apiId ?? null)}
          />
        </div>

        <div className="mt-5 lg:mt-7">
          {club && metaFor !== club ? (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)] lg:gap-6" aria-busy="true">
              <div className="hc-skeleton h-[300px] rounded-card-lg lg:h-[440px]" />
              <div className="hc-skeleton hidden rounded-card lg:block" />
            </div>
          ) : club ? (
            <>
              <h2 className="mb-3 font-display text-[22px] font-bold uppercase lg:mb-4 lg:text-[26px]" data-testid="noticias-club">
                {t("noticias.of_club", { club: label })}
              </h2>
              <NewsFeedCards
                variant="full"
                limit={10}
                teamName={club}
                primaryColor={team.palette.accent}
                clubMeta={meta}
                crest={team.crest}
                nickname={team.nickname}
                bgColor={team.palette.primary}
                fgColor={team.palette.onPrimary}
                stripes={team.palette}
              />
              <p className="mt-5 text-[13px] text-hc-faint lg:text-[14px]">{t("inicio.news_sources")}</p>
            </>
          ) : (
            <p className="rounded-card-lg border border-white/[.07] bg-hc-surface p-6 text-center text-hc-muted">{t("noticias.pick")}</p>
          )}
        </div>
      </main>
    </div>
  );
}
