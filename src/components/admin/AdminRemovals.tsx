/**
 * [CAMINHO]: src/components/admin/AdminRemovals.tsx
 * [MÓDULO]: Planilha "Apagados e resetados": o que foi recusado, apagado, anonimizado ou resetado, por quem e quando.
 * Os dados vêm do livro no banco (gravado sozinho por gatilho). Só a equipe do Admin lê.
 */
import { useCallback, useEffect, useState } from "react";
import { Download, Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { clubDisplayName } from "@/lib/display-names";

export type Removal = {
  id: string;
  quando: string;
  acao: string;
  quantidade: number;
  quem: string | null;
  nome: string | null;
  email: string | null;
  clube: string | null;
  cidade: string | null;
  estado: string | null;
  mesmo_ip: number;
  mesmo_aparelho: number;
};

const ACTION: Record<string, string> = {
  recusado: "Voto recusado",
  deletado: "Voto apagado",
  torcedor_apagado: "Torcedor apagado",
  cadastro_anonimizado: "Cadastro anonimizado (pedido da pessoa)",
  reset_meu_voto: "Meu voto resetado",
  reset_ficticios: "Votos fictícios resetados",
};

const when = (iso: string) => new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", dateStyle: "short", timeStyle: "short" });
const HEAD = ["Data", "O que foi feito", "Quantos", "Feito por", "Nome", "E-mail", "Clube", "Cidade", "UF", "Outros no mesmo IP", "Outros no mesmo aparelho"];
const cells = (r: Removal) => [
  when(r.quando), ACTION[r.acao] || r.acao, r.quantidade, r.quem || "", r.nome || "", r.email || "",
  r.clube ? clubDisplayName(r.clube) : "", r.cidade || "", r.estado || "", r.mesmo_ip, r.mesmo_aparelho,
];

/** Arquivo que o Excel em português abre direto (ponto e vírgula). Texto começando com = + - @ não vira fórmula. */
export function removalsCsv(rows: Removal[]): string {
  const safe = (v: unknown) => {
    const s = String(v ?? "");
    return `"${(/^[=+\-@]/.test(s) ? `'${s}` : s).replace(/"/g, '""')}"`;
  };
  return "\uFEFF" + [HEAD, ...rows.map(cells)].map((line) => line.map(safe).join(";")).join("\r\n");
}

export default function AdminRemovals() {
  const [rows, setRows] = useState<Removal[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data, error } = await (supabase as any).rpc("admin_planilha_apagados");
      if (error || !Array.isArray(data)) return setFailed(true);
      setRows(data as Removal[]);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const download = () => {
    const url = URL.createObjectURL(new Blob([removalsCsv(rows || [])], { type: "text/csv;charset=utf-8" }));
    const a = document.createElement("a");
    a.href = url;
    a.download = `apagados-e-resetados-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (failed)
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-destructive">Não consegui buscar a planilha agora.</p>
        <Button variant="outline" onClick={() => void load()}>Tentar de novo</Button>
      </div>
    );

  if (!rows)
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Buscando a planilha" />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">Tudo que foi recusado, apagado ou resetado a partir de 16/12/2026. O que saiu antes disso não ficou registrado.</p>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => void load()}>
            <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Atualizar
          </Button>
          <Button size="sm" onClick={download} disabled={rows.length === 0}>
            <Download className="mr-2 h-4 w-4" aria-hidden /> Baixar planilha
          </Button>
        </div>
      </div>
      <Card className="overflow-x-auto border-border bg-card">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-xs uppercase text-muted-foreground">
              {["Data", "O que foi feito", "Quem era", "Clube", "Cidade", "Feito por"].map((h) => (
                <th key={h} className="whitespace-nowrap p-2">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className="p-8 text-center text-muted-foreground" data-testid="removals-empty">Nada foi apagado ou resetado ainda.</td>
              </tr>
            )}
            {rows.map((r) => (
              <tr key={r.id} className="border-b border-border/50 align-top" data-testid="removal-row">
                <td className="whitespace-nowrap p-2">{when(r.quando)}</td>
                <td className="p-2 font-bold">
                  {ACTION[r.acao] || r.acao}
                  {r.quantidade > 1 ? ` (${r.quantidade})` : ""}
                </td>
                <td className="p-2">
                  {r.nome || "—"}
                  {r.email && <span className="block break-all text-xs text-muted-foreground">{r.email}</span>}
                </td>
                <td className="p-2">{r.clube ? clubDisplayName(r.clube) : "—"}</td>
                <td className="p-2">{[r.cidade, r.estado].filter(Boolean).join("/") || "—"}</td>
                <td className="p-2">{r.quem || "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
