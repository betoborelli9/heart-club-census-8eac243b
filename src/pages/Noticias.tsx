/**
 * [CAMINHO]: src/pages/Noticias.tsx
 * [MÓDULO]: NOTÍCIAS (visual novo). Seletor: time do coração em destaque + até 4 simpatias (só o escudo). Tocou, a página mostra as
 * notícias daquele time e assume a cor dele. Busca: "Notícias de qualquer clube do mundo". 1 notícia em destaque + lista; cada uma
 * abre no site de origem. Fonte: o mesmo servidor de notícias do Painel (RSS por clube, com a leitura que não confunde clubes de
 * mesmo nome). Só título, fonte e link — nunca texto nem foto das matérias.
 */
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { useUser } from "@/contexts/UserContext";
import { useViewedClub } from "@/contexts/ViewedClubContext";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useTeamPalette } from "@/hooks/useTeamPalette";
import { useMySympathies } from "@/hooks/useMySympathies";
import { PageHeader } from "@/components/PageHeader";
import { ClubSelectorRow } from "@/components/ClubSelectorRow";
import { ClubSearch } from "@/components/dashboard/ClubSearch";
import NewsFeedCards from "@/components/dashboard/NewsFeedCards";

type Meta = { apiId: string | null; cidade: string | null; pais: string | null; nomeCurto: string | null };

export default function Noticias() {
  const { t } = useTranslationApp();
  const navigate = useNavigate();
  const { user, isAuthenticated, isAuthReady } = useUser() as any;
  const { heartClubName, viewedClubName, setViewedClubName } = useViewedClub();
  const sympathies = useMySympathies();
  const club = viewedClubName || heartClubName || "";
  const team = useTeamPalette(club);
  const [meta, setMeta] = useState<Meta | null>(null);
  // só busca as notícias depois de saber a cidade/país do clube (evita buscar duas vezes e confundir clubes de mesmo nome)
  const [metaFor, setMetaFor] = useState("");

  useEffect(() => {
    if (isAuthReady && !isAuthenticated) navigate("/login", { replace: true });
  }, [isAuthReady, isAuthenticated, navigate]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0 });
  }, [club]);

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

  return (
    <div className="min-h-screen overflow-x-hidden bg-black pb-28 font-sans text-white" data-testid="noticias-page">
      <PageHeader palette={team.palette} userId={user?.id} />
      <main className="mx-auto max-w-3xl space-y-4 px-4 pt-4">
        <h1 className="text-3xl font-black uppercase tracking-tight">📰 {t("noticias.title")}</h1>

        <ClubSelectorRow
          heartName={heartClubName}
          sympathies={sympathies}
          selected={club}
          accent={team.palette.accent}
          onSelect={(name, apiId) => setViewedClubName(name, apiId)}
        />

        <ClubSearch placeholder={t("noticias.search")} onSelect={(c) => setViewedClubName(c.name, c.api_id)} />

        {club && metaFor !== club ? (
          <p className="py-10 text-center text-white/45">…</p>
        ) : club ? (
          <>
            <p className="text-sm font-bold uppercase tracking-wider text-white/55" data-testid="noticias-club">
              {team.nickname || club}
            </p>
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
            />
          </>
        ) : (
          <p className="py-10 text-center text-white/55">{t("noticias.pick")}</p>
        )}
      </main>
    </div>
  );
}
