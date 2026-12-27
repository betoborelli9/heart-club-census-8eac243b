/**
 * [CAMINHO]: src/pages/Admin/PageAudience.tsx
 * [MÓDULO]: Audiência por página (24/12/2026, pedido do Beto) — para dar preço a cada página com parceiros.
 * Conta PESSOAS diferentes, nunca cliques. 7 e 30 dias são dias completos (até ontem); hoje aparece separado.
 * Só números somados: nada de nome ou e-mail. Clube com menos de 10 pessoas aparece aqui, mas não vai para o PDF.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, FileDown, Loader2, RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { clubDisplayName } from "@/lib/display-names";
import { exportBrandedPdf, type PdfSection } from "@/lib/pdf-export";
import { isStaff } from "@/lib/staff";

export type Num = { hoje: number; d7: number; d7_antes: number; d30: number; voltaram: number; media_dia: number };
export type PageNum = Num & { k: string };
export type ClubNum = Num & { id: string; nome: string };
export type Audience = { gerado_em: string; hoje: string; paginas: PageNum[]; dias: { k: string; dia: string; n: number }[]; clubes: ClubNum[] };

/** Mínimo de pessoas para um número ir ao parceiro: abaixo disso não vende e pode acabar identificando alguém. */
export const MIN_PARTNER = 10;

const LABEL: Record<string, { nome: string; nota?: string }> = {
  inicio: { nome: "Início do torcedor" },
  ranking: { nome: "Ranking" },
  clubes: { nome: "Páginas dos clubes", nota: "todas somadas" },
  jogos: { nome: "Jogos" },
  mapa: { nome: "Mapa de Calor" },
  noticias: { nome: "Notícias" },
  embaixador: { nome: "Embaixador" },
  simpatias: { nome: "Simpatias", nota: "aparece uma vez, logo depois do voto" },
  censo: { nome: "Complete o seu censo", nota: "página nova" },
  confirmar: { nome: "Confirmar voto" },
  entrada: { nome: "Porta de entrada", nota: "pode ter robôs e gente que saiu sem votar" },
};
const ENTRY = new Set(["entrada", "confirmar"]);

const nf = (n: number) => n.toLocaleString("pt-BR");
export const returnRate = (n: Num) => (n.d30 ? Math.round((n.voltaram / n.d30) * 100) : 0);

/** Compara 7 dias completos com os 7 anteriores. Com base pequena não inventa tendência. */
export function trend(n: Num): string {
  if (n.d7_antes < MIN_PARTNER) return "ainda sem base para comparar";
  const p = Math.round(((n.d7 - n.d7_antes) / n.d7_antes) * 100);
  return p === 0 ? "estável" : p > 0 ? `subiu ${p}%` : `caiu ${-p}%`;
}

export const fanPages = (a: Audience) => a.paginas.filter((p) => p.k !== "total" && !ENTRY.has(p.k) && LABEL[p.k]);

/** Os 30 dias completos, com zero nos dias sem ninguém (dia vazio não pode sumir do gráfico). */
export function daily(a: Audience, k: string): { dia: string; n: number }[] {
  const by = new Map(a.dias.filter((d) => d.k === k).map((d) => [d.dia, d.n]));
  const [y, m, d] = a.hoje.split("-").map(Number);
  return Array.from({ length: 30 }, (_, i) => {
    const dia = new Date(Date.UTC(y, m - 1, d - 30 + i)).toISOString().slice(0, 10);
    return { dia, n: by.get(dia) ?? 0 };
  });
}

/** O PDF do parceiro: só páginas do torcedor e clubes com base mínima, sem a porta de entrada. */
export function pdfSections(a: Audience): PdfSection[] {
  const head = ["Pessoas (30 dias)", "Média por dia", "Pessoas (7 dias)", "Voltaram em outro dia"];
  const row = (nome: string, n: Num) => [nome, nf(n.d30), nf(n.media_dia), nf(n.d7), `${nf(n.voltaram)} (${returnRate(n)}%)`];
  const total = a.paginas.find((p) => p.k === "total");
  const clubes = a.clubes.filter((c) => c.d30 >= MIN_PARTNER);
  return [
    { title: "Audiência por página", head: ["Página", ...head], body: [
      ...fanPages(a).filter((p) => p.d30 >= MIN_PARTNER).map((p) => row(LABEL[p.k].nome, p)),
      ...(total ? [row("Total (cada pessoa conta uma vez)", total)] : []),
    ] },
    ...(clubes.length ? [{ title: "Páginas de clube", head: ["Clube", ...head], body: clubes.map((c) => row(clubDisplayName(c.nome), c)) }] : []),
    { title: "Como contamos", head: ["Regra"], body: [
      ["Contamos pessoas diferentes, não cliques: quem abre a página dez vezes conta uma."],
      ["Os períodos são de dias completos, até ontem, no horário de Brasília."],
      ["A equipe do Heart Club fica fora da conta."],
      ["A mesma pessoa pode aparecer em mais de uma página: não some as linhas."],
    ] },
  ];
}

function Row({ nome, nota, n, max, active, onClick }: { nome: string; nota?: string; n: Num; max: number; active?: boolean; onClick?: () => void }) {
  const body = (
    <>
      <div className="flex items-baseline justify-between gap-3">
        <span className="min-w-0 text-sm font-bold">{nome}{nota && <span className="ml-1 text-xs font-normal text-muted-foreground">({nota})</span>}</span>
        <span className="shrink-0 text-xl font-black tabular-nums">{nf(n.d30)}</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-primary" style={{ width: `${max ? Math.max(1, (n.d30 / max) * 100) : 0}%` }} /></div>
      <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Hoje <b className="text-foreground">{nf(n.hoje)}</b></span>
        <span>Média <b className="text-foreground">{nf(n.media_dia)}</b> por dia</span>
        <span>7 dias <b className="text-foreground">{nf(n.d7)}</b> · {trend(n)}</span>
        <span>Voltaram <b className="text-foreground">{nf(n.voltaram)}</b> ({returnRate(n)}%)</span>
      </p>
    </>
  );
  const cls = `block w-full rounded-xl border p-3 text-left ${active ? "border-primary bg-primary/10" : "border-white/10"}`;
  return onClick
    ? <button type="button" className={cls} aria-pressed={active} onClick={onClick}>{body}</button>
    : <div className={cls}>{body}</div>;
}

export default function PageAudience() {
  const navigate = useNavigate();
  const { user, profile, isLoading } = useUser();
  const allowed = !!user && isStaff(user.email, profile?.role);
  const [data, setData] = useState<Audience | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState("inicio");

  useEffect(() => {
    if (!isLoading && !user) navigate("/login");
  }, [isLoading, user, navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data: res, error: err } = await (supabase as any).rpc("admin_get_audiencia_paginas");
    // Erro nunca pode parecer "ninguém entrou": mostra a falha.
    if (err || !Array.isArray(res?.paginas)) setError(err?.message || "resposta inesperada do servidor");
    else { setData(res as Audience); setError(null); }
    setLoading(false);
  }, []);

  useEffect(() => { if (allowed) void load(); }, [allowed, load]);

  const pages = useMemo(() => (data ? fanPages(data) : []), [data]);
  const days = useMemo(() => (data ? daily(data, selected) : []), [data, selected]);

  if (isLoading) return <div className="grid min-h-screen place-items-center bg-background"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  if (!allowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6 text-center text-foreground" data-testid="audience-denied">
        <div><ShieldAlert className="mx-auto h-8 w-8 text-primary" /><p className="mt-3 font-bold">Página só do administrador.</p></div>
      </div>
    );
  }

  const total = data?.paginas.find((p) => p.k === "total");
  const entry = data?.paginas.filter((p) => ENTRY.has(p.k)) ?? [];
  const peak = Math.max(1, ...days.map((d) => d.n));
  const br = (iso: string) => iso.split("-").reverse().slice(0, 2).join("/");

  const pdf = () => data && void exportBrandedPdf({
    filename: `heart-club-audiencia-${data.hoje}.pdf`,
    title: "Audiência por página",
    subtitle: "votenoseutime.com.br · pessoas diferentes nos últimos 30 dias completos",
    sections: pdfSections(data),
  });

  return (
    <div className="min-h-screen bg-background px-4 py-6 text-foreground" data-testid="audience-page">
      <div className="mx-auto max-w-5xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/admin")}><ArrowLeft className="h-4 w-4" /> Admin</Button>
            <h1 className="text-lg font-black uppercase italic">Audiência por página</h1>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={pdf} disabled={!data} data-testid="audience-pdf"><FileDown className="h-4 w-4" /> PDF para parceiro</Button>
            <Button size="sm" variant="outline" aria-label="Atualizar" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive" data-testid="audience-error">
            Não consegui carregar a audiência (isso NÃO quer dizer que ninguém entrou). Detalhe: {error}
          </p>
        )}
        {!data && !error && <Loader2 className="mx-auto h-6 w-6 animate-spin text-primary" />}

        {data && total && (
          <>
            <section className="grid grid-cols-3 gap-2 sm:gap-3" data-testid="audience-total">
              {[
                { v: nf(total.d30), l: "pessoas em 30 dias" },
                { v: nf(total.media_dia), l: "pessoas por dia, em média" },
                { v: nf(total.voltaram), l: `voltaram em outro dia (${returnRate(total)}%)` },
              ].map((c) => (
                <div key={c.l} className="rounded-2xl border border-white/10 p-3 text-center sm:p-4">
                  <p className="text-2xl font-black tabular-nums text-primary sm:text-3xl">{c.v}</p>
                  <p className="mt-1 text-[11px] leading-tight text-muted-foreground sm:text-xs">{c.l}</p>
                </div>
              ))}
            </section>

            <section className="rounded-2xl border border-white/10 p-4" data-testid="audience-chart">
              <p className="text-sm font-bold">{LABEL[selected].nome}: pessoas por dia</p>
              <div className="mt-3 flex h-28 items-end gap-[3px]" role="img" aria-label={`Pessoas por dia em ${LABEL[selected].nome}, do dia ${br(days[0].dia)} ao dia ${br(days[29].dia)}. Maior dia: ${peak}.`}>
                {days.map((d) => (
                  <div key={d.dia} title={`${br(d.dia)}: ${d.n}`} className="flex h-full flex-1 flex-col justify-end">
                    {d.n === peak && <span className="text-center text-[10px] font-bold leading-4">{d.n}</span>}
                    <div className={d.n ? "rounded-t-sm bg-primary" : "bg-white/15"} style={{ height: d.n ? `${Math.max(3, (d.n / peak) * 82)}%` : "2px" }} />
                  </div>
                ))}
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-muted-foreground"><span>{br(days[0].dia)}</span><span>{br(days[29].dia)}</span></div>
            </section>

            <section className="space-y-2" data-testid="audience-pages">
              <p className="text-xs font-black uppercase text-muted-foreground">Páginas do torcedor · pessoas em 30 dias (toque para ver o dia a dia)</p>
              {pages.map((p) => <Row key={p.k} nome={LABEL[p.k].nome} nota={LABEL[p.k].nota} n={p} max={pages[0].d30} active={p.k === selected} onClick={() => setSelected(p.k)} />)}
            </section>

            <section className="space-y-2" data-testid="audience-clubs">
              <p className="text-xs font-black uppercase text-muted-foreground">Páginas de clube, clube por clube · pessoas em 30 dias</p>
              {data.clubes.filter((c) => c.d30 >= MIN_PARTNER).map((c) => <Row key={c.id} nome={clubDisplayName(c.nome)} n={c} max={data.clubes[0].d30} />)}
              {data.clubes.some((c) => c.d30 > 0 && c.d30 < MIN_PARTNER) && (
                <p className="rounded-xl border border-white/10 p-3 text-xs leading-relaxed text-muted-foreground" data-testid="audience-small-clubs">
                  <b className="text-foreground">Menos de {MIN_PARTNER} pessoas (não vão para o PDF):</b>{" "}
                  {data.clubes.filter((c) => c.d30 > 0 && c.d30 < MIN_PARTNER).map((c) => `${clubDisplayName(c.nome)} ${c.d30}`).join(" · ")}
                </p>
              )}
            </section>

            <section className="space-y-2" data-testid="audience-entry">
              <p className="text-xs font-black uppercase text-muted-foreground">Entrada e votação · só para você, não vão para o PDF</p>
              {entry.map((p) => <Row key={p.k} nome={LABEL[p.k].nome} nota={LABEL[p.k].nota} n={p} max={Math.max(...entry.map((e) => e.d30))} />)}
            </section>

            <p className="text-xs leading-relaxed text-muted-foreground">
              Conta pessoas diferentes, não cliques. 7 e 30 dias são dias completos, até ontem. A mesma pessoa aparece em mais de uma página, por isso as linhas não se somam. Você e o gestor ficam fora da conta.
            </p>
          </>
        )}
      </div>
    </div>
  );
}
