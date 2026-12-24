/**
 * [CAMINHO]: src/pages/Admin/FanJourney.tsx
 * [MÓDULO]: Relatório dos torcedores (21/12/2026, pedido do Beto) — a um clique no Admin, para dono e gestor.
 * TODO torcedor que votou (novo ou antigo) numa linha: páginas que já abriu, dados que ainda faltam, último acesso.
 * Atualiza sozinho: na hora em que alguém abre uma página ou vota (Realtime) e a cada 60 s.
 * Filtros "não abriu a página X" / "falta o dado Y" e botão para baixar a planilha (CSV, abre no Excel).
 *
 * REGRA FIXA: tem nome e e-mail de torcedor — SOMENTE do Admin. Nunca vai para relatório de parceiro.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Download, Loader2, RefreshCw, Search, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useUser } from "@/contexts/UserContext";
import { supabase } from "@/integrations/supabase/client";
import { isStaff } from "@/lib/staff";
import CensusPanel from "@/components/admin/CensusPanel";
import PlacesPanel from "@/components/admin/PlacesPanel";

export type FanRow = {
  user_id: string;
  nome: string;
  email: string | null;
  clube_nome: string | null;
  cidade: string | null;
  votou_em: string | null;
  ultimo_acesso: string | null;
  acessos: number;
  viu_inicio: boolean;
  viu_ranking: boolean;
  viu_mapa: boolean;
  viu_embaixador: boolean;
  viu_clube: boolean;
  viu_jogos: boolean;
  viu_noticias: boolean;
  falta_termos: boolean;
  falta_endereco: boolean;
  falta_nascimento: boolean;
  falta_genero: boolean;
  falta_profissao: boolean;
  falta_whatsapp: boolean;
  falta_escolaridade: boolean;
};

type PageKey = "viu_inicio" | "viu_ranking" | "viu_mapa" | "viu_embaixador" | "viu_clube" | "viu_jogos" | "viu_noticias";
type DataKey = "falta_termos" | "falta_endereco" | "falta_nascimento" | "falta_genero" | "falta_profissao" | "falta_whatsapp" | "falta_escolaridade";

export const PAGES: { key: PageKey; label: string }[] = [
  { key: "viu_inicio", label: "Início" },
  { key: "viu_ranking", label: "Ranking" },
  { key: "viu_mapa", label: "Mapa de Calor" },
  { key: "viu_embaixador", label: "Embaixador" },
  { key: "viu_clube", label: "Página do clube" },
  { key: "viu_jogos", label: "Jogos" },
  { key: "viu_noticias", label: "Notícias" },
];

/** Cada dado e a página onde o torcedor preenche (22/12/2026: "Completar perfil" pede todos os que faltam). */
export const DATA: { key: DataKey; label: string; where: string }[] = [
  { key: "falta_termos", label: "Termos", where: "Confirmar voto" },
  { key: "falta_endereco", label: "Território", where: "Completar perfil e Mapa" },
  { key: "falta_profissao", label: "Profissão", where: "Completar perfil" },
  { key: "falta_whatsapp", label: "WhatsApp", where: "Completar perfil, opcional" },
  { key: "falta_nascimento", label: "Nascimento", where: "Completar perfil" },
  { key: "falta_genero", label: "Gênero", where: "Completar perfil" },
  { key: "falta_escolaridade", label: "Escolaridade", where: "Completar perfil" },
];

/** Base de cada dado, para clubes e imprensa: "32 de 454 votos (7%)". */
export function dataBase(rows: FanRow[], key: DataKey) {
  const filled = rows.filter((r) => !r[key]).length;
  return { filled, total: rows.length, percent: rows.length ? Math.round((filled / rows.length) * 100) : 0 };
}

/** O que falta para ESTE torcedor, em palavras (base dos e-mails personalizados). WhatsApp é opcional: aparece, mas não conta como incompleto. */
export function missingOf(r: FanRow): string[] {
  return DATA.filter((d) => r[d.key]).map((d) =>
    d.key === "falta_endereco" ? (r.cidade ? "Confirmar a cidade" : "Cidade") : d.key === "falta_whatsapp" ? "WhatsApp (opcional)" : d.label,
  );
}
export const isIncomplete = (r: FanRow) => DATA.some((d) => d.key !== "falta_whatsapp" && r[d.key]);

type Filter = { kind: "todos" } | { kind: "incompletos" } | { kind: "completos" } | { kind: "sem_cidade" } | { kind: "pagina"; key: PageKey } | { kind: "dado"; key: DataKey };

const fmt = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" }) : "—";

export function matches(r: FanRow, f: Filter): boolean {
  if (f.kind === "pagina") return !r[f.key];
  if (f.kind === "dado") return r[f.key];
  if (f.kind === "incompletos") return isIncomplete(r);
  if (f.kind === "completos") return !isIncomplete(r);
  if (f.kind === "sem_cidade") return !r.cidade;
  return true;
}

/** Planilha CSV com ";" (o Excel em português abre direto em colunas) e BOM para os acentos. */
export function toCsv(rows: FanRow[]): string {
  const head = ["Nome", "E-mail", "Clube", "Cidade", "Votou em", "Último acesso", "Acessos",
    ...PAGES.map((p) => `Abriu ${p.label}`), ...DATA.map((d) => `Falta ${d.label}`), "O que falta"];
  const cell = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [r.nome, r.email, r.clube_nome, r.cidade, fmt(r.votou_em), fmt(r.ultimo_acesso), r.acessos,
    ...PAGES.map((p) => (r[p.key] ? "sim" : "NÃO")), ...DATA.map((d) => (r[d.key] ? "FALTA" : "ok")), missingOf(r).join(", ")].map(cell).join(";"));
  return "\uFEFF" + [head.map(cell).join(";"), ...lines].join("\r\n");
}

export default function FanJourney() {
  const navigate = useNavigate();
  const { user, profile, isLoading } = useUser();
  const allowed = !!user && isStaff(user.email, profile?.role);
  const [rows, setRows] = useState<FanRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [updatedAt, setUpdatedAt] = useState<Date | null>(null);
  const [filter, setFilter] = useState<Filter>({ kind: "todos" });
  const [query, setQuery] = useState("");

  useEffect(() => {
    if (!isLoading && !user) navigate("/login");
  }, [isLoading, user, navigate]);

  const load = useCallback(async () => {
    setLoading(true);
    const { data, error: err } = await (supabase as any).rpc("admin_get_fan_journey");
    if (err || !Array.isArray(data)) {
      // Erro nunca pode parecer "ninguém faltando": mostra a falha.
      setError(err?.message || "resposta inesperada do servidor");
    } else {
      setRows(data as FanRow[]);
      setError(null);
      setUpdatedAt(new Date());
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!allowed) return;
    void load();
    let timer: ReturnType<typeof setTimeout> | null = null;
    const soon = () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => void load(), 3000);
    };
    const ch = supabase
      .channel("fan-journey")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "access_log" }, soon)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "votos" }, soon)
      .subscribe();
    const every = setInterval(() => void load(), 60_000);
    return () => {
      if (timer) clearTimeout(timer);
      clearInterval(every);
      void supabase.removeChannel(ch);
    };
  }, [allowed, load]);

  const total = rows?.length ?? 0;
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (rows || [])
      .filter((r) => matches(r, filter))
      .filter((r) => !q || [r.nome, r.email, r.clube_nome, r.cidade].some((v) => (v || "").toLowerCase().includes(q)));
  }, [rows, filter, query]);

  const download = () => {
    const blob = new Blob([toCsv(visible)], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `torcedores-heart-club-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };

  if (isLoading) {
    return <div className="grid min-h-screen place-items-center bg-background"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }
  if (!allowed) {
    return (
      <div className="grid min-h-screen place-items-center bg-background p-6 text-center text-foreground" data-testid="fan-journey-denied">
        <div>
          <ShieldAlert className="mx-auto h-8 w-8 text-primary" />
          <p className="mt-3 font-bold">Página só do administrador.</p>
        </div>
      </div>
    );
  }

  const chip = (active: boolean) =>
    `rounded-full border px-3 py-1 text-xs font-bold ${active ? "border-primary bg-primary text-primary-foreground" : "border-white/15 text-foreground hover:border-primary"}`;
  const same = (f: Filter) => JSON.stringify(f) === JSON.stringify(filter);

  return (
    <div className="min-h-screen bg-background px-4 py-6 text-foreground" data-testid="fan-journey-page">
      <div className="mx-auto max-w-7xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => navigate("/admin")}><ArrowLeft className="h-4 w-4" /> Admin</Button>
            <h1 className="text-lg font-black uppercase italic">Relatório dos torcedores</h1>
          </div>
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span data-testid="fan-journey-updated">{updatedAt ? `Atualizado às ${updatedAt.toLocaleTimeString("pt-BR")} · ao vivo` : "Carregando…"}</span>
            <Button size="sm" variant="outline" onClick={() => void load()} disabled={loading}>
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
            </Button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive" data-testid="fan-journey-error">
            Não consegui carregar o relatório (isso NÃO quer dizer que está tudo preenchido). Detalhe: {error}
          </p>
        )}

        {rows && (
          <>
            <section className="grid gap-3 sm:grid-cols-2" data-testid="fan-journey-summary">
              <div className="rounded-2xl border border-white/10 p-4">
                <p className="text-xs font-black uppercase text-muted-foreground">Não abriram a página ({total} votaram)</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {PAGES.map((p) => {
                    const n = rows.filter((r) => !r[p.key]).length;
                    return (
                      <button key={p.key} className={chip(same({ kind: "pagina", key: p.key }))} onClick={() => setFilter({ kind: "pagina", key: p.key })} data-testid={`fj-page-${p.key}`}>
                        {p.label}: {n}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="rounded-2xl border border-white/10 p-4">
                <p className="text-xs font-black uppercase text-muted-foreground">Dado que ainda falta (onde se preenche)</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {DATA.map((d) => {
                    const n = rows.filter((r) => r[d.key]).length;
                    return (
                      <button key={d.key} className={chip(same({ kind: "dado", key: d.key }))} onClick={() => setFilter({ kind: "dado", key: d.key })} title={d.where} data-testid={`fj-data-${d.key}`}>
                        {d.label}: {n} <span className="font-normal opacity-70">({d.where})</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 p-4" data-testid="fan-journey-base">
              <p className="text-xs font-black uppercase text-muted-foreground">Base de cada dado (informe junto com qualquer número para clubes e imprensa)</p>
              <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {DATA.map((d) => {
                  const b = dataBase(rows, d.key);
                  return (
                    <div key={d.key} data-testid={`fj-base-${d.key}`}>
                      <p className="flex justify-between gap-2 text-xs"><span className="font-bold">{d.label}</span><span>{b.filled} de {b.total} votos ({b.percent}%)</span></p>
                      <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-primary" style={{ width: `${b.percent}%` }} /></div>
                    </div>
                  );
                })}
              </div>
            </section>

            <CensusPanel refreshKey={updatedAt?.getTime() ?? 0} />
            <PlacesPanel refreshKey={updatedAt?.getTime() ?? 0} />

            <div className="flex flex-wrap items-center gap-2">
              <button className={chip(filter.kind === "todos")} onClick={() => setFilter({ kind: "todos" })}>Todos: {total}</button>
              {([["incompletos", "Falta algum dado"], ["completos", "Completos"], ["sem_cidade", "Sem cidade"]] as const).map(([kind, label]) => (
                <button key={kind} className={chip(filter.kind === kind)} onClick={() => setFilter({ kind })} data-testid={`fj-${kind}`}>
                  {label}: {rows.filter((r) => matches(r, { kind })).length}
                </button>
              ))}
              <div className="relative min-w-[220px] flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar nome, e-mail, clube ou cidade" className="pl-9" />
              </div>
              <Button size="sm" onClick={download} data-testid="fan-journey-download"><Download className="h-4 w-4" /> Baixar planilha ({visible.length})</Button>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10">
              <table className="w-full text-left text-xs" data-testid="fan-journey-table">
                <thead className="bg-white/5 text-muted-foreground">
                  <tr>
                    <th className="p-2">Torcedor</th>
                    <th className="p-2">Clube</th>
                    <th className="p-2">Último acesso</th>
                    <th className="p-2">Páginas que NÃO abriu</th>
                    <th className="p-2">Dados que faltam</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => {
                    const notSeen = PAGES.filter((p) => !r[p.key]).map((p) => p.label);
                    const missing = missingOf(r);
                    return (
                      <tr key={r.user_id} className="border-t border-white/5 align-top">
                        <td className="p-2"><p className="font-bold">{r.nome}</p><p className="text-muted-foreground">{r.email}</p></td>
                        <td className="p-2">{r.clube_nome || "—"}<p className="text-muted-foreground">{r.cidade || ""}</p></td>
                        <td className="p-2 whitespace-nowrap">{r.acessos ? `${fmt(r.ultimo_acesso)} · ${r.acessos}x` : "nunca registrado"}</td>
                        <td className="p-2 text-primary">{notSeen.join(", ") || "abriu todas ✓"}</td>
                        <td className="p-2" data-testid="fj-missing">
                          {missing.length === 0 ? "completo ✓" : (
                            <span className="flex flex-wrap gap-1">{missing.map((m) => <span key={m} className="whitespace-nowrap rounded-full border border-white/15 px-2 py-0.5">{m}</span>)}</span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {visible.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Ninguém neste filtro.</p>}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
