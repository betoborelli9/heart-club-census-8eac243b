/**
 * [CAMINHO]: src/pages/Admin/ClubBanner.tsx
 * [MÓDULO]: ADMIN — Banner com QR Code de QUALQUER clube do mundo (dono e gestor).
 * Pesquisa o clube (cadastro + API-Football) → banner pronto (Heart Club + escudo + QR Code que abre a votação
 * já no clube) → enviar no WhatsApp, baixar ou copiar o link. Feito para levar o censo a presidentes e parceiros.
 * Clube que só existe na API-Football é gravado no cadastro (o mesmo caminho da busca do torcedor), senão o
 * QR Code abriria a busca normal em vez do clube.
 */
import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Copy, Download, Loader2, Search, Share2, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { isStaff } from "@/lib/staff";
import { persistClubsIfMissing, type ClubSearchResult } from "@/lib/search-clubs";
import { ResultsList, resultPlace, useClubSearch } from "@/components/entrar/ClubSearchBox";
import { clubDisplayName } from "@/lib/display-names";
import { clubVotePath, findClubByLink } from "@/lib/club-link";
import { bannerMessage, drawClubBanner, loadImage } from "@/lib/club-banner";
import { toast } from "sonner";

const SITE = "https://votenoseutime.com.br";

/** Escudo que o navegador consegue desenhar: o servidor devolve a imagem pronta (evita o bloqueio do media.api-sports.io). */
async function crestFor(club: ClubSearchResult): Promise<HTMLImageElement | null> {
  try {
    const { data } = await supabase.functions.invoke("resolve-club-logo", {
      body: { clubName: club.name, ...(club.logo ? { logoUrl: club.logo } : {}) },
    });
    const url = (data as { url?: string } | null)?.url;
    const img = await loadImage(url);
    if (img) return img;
  } catch {
    /* tenta o endereço direto */
  }
  return loadImage(club.logo);
}

type Ready = { club: ClubSearchResult; link: string; linkOk: boolean; headline: string; crest: HTMLImageElement | null };

const ClubBanner = () => {
  const navigate = useNavigate();
  const { user, profile, isLoading } = useUser();
  const allowed = !!user && isStaff(user.email, profile?.role);
  const search = useClubSearch();
  const [busy, setBusy] = useState(false);
  const [ready, setReady] = useState<Ready | null>(null);
  const [headline, setHeadline] = useState("");
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!isLoading && !user) navigate("/login");
  }, [isLoading, user, navigate]);

  const pick = async (club: ClubSearchResult) => {
    search.reset();
    setBusy(true);
    setReady(null);
    try {
      // garante o clube no cadastro, para o QR Code abrir já nele
      let found = await findClubByLink(clubVotePath(club).slice("/time/".length));
      if (!found && club.source === "api") {
        await persistClubsIfMissing([club]);
        found = await findClubByLink(clubVotePath(club).slice("/time/".length));
      }
      const base = found ?? club;
      const { data: row } = base.api_id
        ? await supabase.from("clubes_cache").select("apelido").eq("api_id", String(base.api_id) as never).maybeSingle()
        : { data: null };
      const name = clubDisplayName(base.name) || base.name;
      const apelido = ((row as { apelido?: string | null } | null)?.apelido || "").trim();
      const h = `Torcida do ${apelido || name},`;
      const crest = await crestFor(base);
      setHeadline(h);
      setReady({ club: base, link: SITE + clubVotePath(base), linkOk: !!found, headline: h, crest });
    } catch (err) {
      console.error("[BANNER] falhou", err);
      toast.error("Não consegui montar o banner. Tente de novo.");
    } finally {
      setBusy(false);
    }
  };

  // redesenha quando o clube ou a chamada mudam
  useEffect(() => {
    if (!ready || !canvasRef.current) return;
    const name = clubDisplayName(ready.club.name) || ready.club.name;
    void drawClubBanner(canvasRef.current, { clubName: name, headline: headline || ready.headline, link: ready.link, crest: ready.crest });
  }, [ready, headline]);

  const blob = () => new Promise<Blob | null>((res) => (canvasRef.current ? canvasRef.current.toBlob((b) => res(b), "image/png") : res(null)));
  const fileName = () => `banner-heart-club-${clubVotePath(ready!.club).slice(6)}.png`;
  const download = async () => {
    const b = await blob();
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = fileName();
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const sendWhatsApp = async () => {
    if (!ready) return;
    const text = bannerMessage(clubDisplayName(ready.club.name) || ready.club.name, ready.link);
    const b = await blob();
    const file = b ? new File([b], fileName(), { type: "image/png" }) : null;
    // celular: a imagem vai junto (escolha o WhatsApp na lista); computador: baixa a imagem e abre o WhatsApp com o texto
    if (file && navigator.canShare?.({ files: [file] })) {
      try {
        await navigator.share({ files: [file], text });
        return;
      } catch (err) {
        if ((err as Error)?.name === "AbortError") return;
      }
    }
    await download();
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
    toast.message("A imagem foi baixada: anexe no WhatsApp junto da mensagem.");
  };
  const copyLink = async () => {
    if (!ready) return;
    try {
      await navigator.clipboard.writeText(ready.link);
      toast.success("Link copiado");
    } catch {
      toast.error(ready.link);
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }
  if (!allowed) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-background px-4 text-center">
        <ShieldAlert className="h-12 w-12 text-destructive" />
        <p className="font-bold">Página exclusiva da equipe do Heart Club.</p>
        <Button onClick={() => navigate("/dashboard")}>Voltar</Button>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background px-4 py-6 text-foreground" data-testid="club-banner-page">
      <div className="mx-auto max-w-xl">
        <button type="button" onClick={() => navigate("/admin")} className="mb-4 flex items-center gap-2 text-sm text-muted-foreground">
          <ArrowLeft className="h-4 w-4" /> Voltar ao Admin
        </button>
        <h1 className="font-display text-4xl font-extrabold uppercase">Banner do clube</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Pesquise qualquer clube do mundo. O QR Code abre a votação já no clube: o torcedor só toca em Google ou e-mail.
        </p>

        <div className="relative mt-5">
          <label className="flex h-14 items-center gap-3 rounded-2xl border border-white/10 bg-card px-4">
            <Search className="h-5 w-5 text-muted-foreground" />
            <input
              value={search.query}
              onChange={(e) => search.setQuery(e.target.value)}
              onFocus={() => search.setOpen(true)}
              onBlur={() => setTimeout(() => search.setOpen(false), 200)}
              placeholder="Nome do clube (ex.: Atlético de Madrid)"
              aria-label="Pesquisar clube"
              className="min-w-0 flex-1 bg-transparent text-base outline-none"
            />
          </label>
          <ResultsList results={search.results} loading={search.loading} open={search.open && search.query.trim().length >= 3} onPick={(c) => void pick(c)} />
        </div>

        {busy && (
          <p className="mt-6 flex items-center gap-2 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" /> Montando o banner…
          </p>
        )}

        {ready && !busy && (
          <section className="mt-6" data-testid="club-banner-ready">
            <p className="text-sm text-muted-foreground">
              {ready.club.name} · {resultPlace(ready.club)}
            </p>
            {!ready.linkOk && (
              <p className="mt-2 rounded-xl border border-destructive/40 p-3 text-sm text-destructive" data-testid="club-banner-link-warning">
                Este clube ainda não está no cadastro: o QR Code abre a busca normal, não o clube. Tente de novo em instantes.
              </p>
            )}
            <label className="mt-3 block text-sm font-semibold">
              Chamada (pode mudar)
              <input
                value={headline}
                onChange={(e) => setHeadline(e.target.value.slice(0, 60))}
                className="mt-1 h-11 w-full rounded-xl border border-white/10 bg-card px-3 text-base outline-none"
                data-testid="club-banner-headline"
              />
            </label>
            <canvas ref={canvasRef} className="mt-4 w-full rounded-2xl border border-white/10" data-testid="club-banner-canvas" />
            <div className="mt-4 grid gap-2">
              <Button className="h-12 bg-[#25D366] text-base font-bold text-black hover:bg-[#25D366]/90" onClick={() => void sendWhatsApp()}>
                <Share2 className="mr-2 h-5 w-5" /> Enviar no WhatsApp
              </Button>
              <div className="grid grid-cols-2 gap-2">
                <Button variant="outline" className="h-11" onClick={() => void download()}>
                  <Download className="mr-2 h-4 w-4" /> Baixar imagem
                </Button>
                <Button variant="outline" className="h-11" onClick={() => void copyLink()}>
                  <Copy className="mr-2 h-4 w-4" /> Copiar link
                </Button>
              </div>
              <p className="break-all text-center text-xs text-muted-foreground" data-testid="club-banner-link">{ready.link}</p>
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default ClubBanner;
