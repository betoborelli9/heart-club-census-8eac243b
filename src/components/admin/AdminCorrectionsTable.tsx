/**
 * [CAMINHO]: src/components/admin/AdminCorrectionsTable.tsx
 * [MÓDULO]: ADMIN — CORREÇÕES DE CLUBE PELOS TORCEDORES
 * No topo, o que a IA não confirmou e espera o veredito do administrador (aceitar, usar o valor da IA ou recusar).
 * Embaixo, o histórico de todos os pedidos.
 */

import { useCanManage } from "@/contexts/AdminAccess";
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Loader2 } from "lucide-react";

interface Row {
  id: string;
  user_display_name: string | null;
  
  clube_nome: string;
  field_name: string;
  old_value: string | null;
  suggested_value: string | null;
  applied_value: string | null;
  ai_verdict: string | null;
  ai_reasoning: string | null;
  status: string;
  created_at: string;
}

const FIELD_LABELS: Record<string, string> = {
  rivais_incluir: "Incluir rival",
  rivais_retirar: "Retirar rival",
  rivais: "Rivais",
  cor_primaria: "Cor principal",
  cor_secundaria: "Cor secundária",
  cor_terciaria: "Terceira cor",
  cor_quarta: "Quarta cor",
  apelido: "Apelido",
  mascote: "Mascote",
  tem_feminino: "Time feminino",
  fundado: "Fundação",
  cidade: "Cidade",
  pais: "País",
  estadio_nome: "Estádio",
  estadio_cidade: "Cidade do estádio",
  estadio_capacidade: "Capacidade",
  nome_curto: "Nome curto",
  division: "Divisão",
};
const fieldLabel = (f: string) => FIELD_LABELS[f] || f;
const isRival = (f: string) => f === "rivais_incluir" || f === "rivais_retirar";
const valueText = (f: string, v: string | null) => (f === "tem_feminino" && v ? (v === "true" ? "Sim" : "Não") : v || "—");
const STATUS_LABELS: Record<string, string> = { applied: "No ar", pending: "Esperando você", refused: "Você recusou", rejected: "Não entrou" };

type Decision = "torcedor" | "ia" | "manter";

const verdictColor = (v: string | null) => {
  if (v === "confirmed") return "bg-emerald-600/20 text-emerald-300 border-emerald-600/30";
  if (v === "corrected") return "bg-amber-600/20 text-amber-300 border-amber-600/30";
  if (v === "rejected") return "bg-red-600/20 text-red-300 border-red-600/30";
  if (v === "user_override") return "bg-[#ff6200]/20 text-[#ff6200] border-[#ff6200]/30";
  return "bg-white/10 text-white/70";
};

const verdictLabel = (v: string | null) => {
  if (v === "confirmed") return "✓ Correto";
  if (v === "corrected") return "✎ IA ajustou";
  if (v === "rejected") return "✗ Torcedor errou";
  if (v === "user_override") return "★ Torcedor";
  if (v === "unavailable") return "IA indisponível";
  return v || "—";
};

export default function AdminCorrectionsTable({ onPending }: { onPending?: (n: number) => void }) {
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(true);
  const [onlyWrong, setOnlyWrong] = useState(false);
  const [deciding, setDeciding] = useState<string | null>(null);
  const manage = useCanManage();
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase
        .from("club_corrections")
        .select("*")
        .order("created_at", { ascending: false })
        .limit(500);
      setRows((data as Row[]) || []);
      setLoading(false);
    })();
  }, []);

  const decide = async (row: Row, decision: Decision) => {
    setDeciding(row.id);
    setFailed(null);
    const { data, error } = await supabase.functions.invoke("apply-club-correction", { body: { action: "review", id: row.id, decision } });
    setDeciding(null);
    if (error || !data?.status) {
      setFailed(row.id);
      return;
    }
    const applied = data.status !== "applied" ? null : decision === "ia" ? row.applied_value : row.suggested_value;
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, status: data.status, applied_value: applied } : r)));
  };

  const waiting = rows.filter((r) => r.status === "pending");
  useEffect(() => {
    if (!loading) onPending?.(waiting.length);
  }, [loading, waiting.length, onPending]);
  const action = "min-h-11 rounded-md border px-4 text-sm font-bold transition disabled:opacity-40";

  const filtered = onlyWrong ? rows.filter((r) => r.ai_verdict === "rejected") : rows;
  const wrongCount = rows.filter((r) => r.ai_verdict === "rejected").length;

  return (
    <div className="space-y-6">
    <Card className="bg-card border-border" data-testid="corrections-waiting">
      <CardHeader>
        <CardTitle className="text-foreground">⚖️ Aguardando sua decisão ({waiting.length})</CardTitle>
      </CardHeader>
      <CardContent>
        {waiting.length === 0 ? (
          <p className="text-sm italic text-muted-foreground">{loading ? "Carregando…" : "Nada esperando por você."}</p>
        ) : (
          <ul className="space-y-3">
            {waiting.map((r) => (
              <li key={r.id} className="rounded-lg border border-border bg-white/5 p-4" data-testid={`waiting-${r.id}`}>
                <p className="text-base font-bold text-foreground">{r.clube_nome}</p>
                <p className="mt-1 text-sm text-foreground">
                  {fieldLabel(r.field_name)}: <span className="font-bold text-[#ff6200]">{valueText(r.field_name, r.suggested_value)}</span>
                </p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {!isRival(r.field_name) && <>Hoje: {valueText(r.field_name, r.old_value)} · </>}
                  Pedido de {r.user_display_name || "torcedor"} em {new Date(r.created_at).toLocaleDateString("pt-BR")}
                </p>
                <p className="mt-2 text-sm text-amber-300">
                  {r.ai_verdict === "unavailable" ? "A IA não conseguiu conferir." : "A IA discorda."} {r.ai_reasoning}
                </p>
                {!isRival(r.field_name) && r.applied_value && (
                  <p className="mt-1 text-sm text-foreground">A IA sugere: <span className="font-bold">{valueText(r.field_name, r.applied_value)}</span></p>
                )}
                {manage && (
                <div className="mt-3 flex flex-wrap gap-2">
                  <button type="button" disabled={deciding !== null} onClick={() => decide(r, "torcedor")} className={`${action} border-emerald-600/50 bg-emerald-600/20 text-emerald-200`}>
                    Aceitar o do torcedor
                  </button>
                  {!isRival(r.field_name) && r.applied_value && (
                    <button type="button" disabled={deciding !== null} onClick={() => decide(r, "ia")} className={`${action} border-amber-600/50 bg-amber-600/20 text-amber-200`}>
                      Usar o da IA
                    </button>
                  )}
                  <button type="button" disabled={deciding !== null} onClick={() => decide(r, "manter")} className={`${action} border-red-600/50 bg-red-600/20 text-red-200`}>
                    Recusar
                  </button>
                  {deciding === r.id && <Loader2 className="h-5 w-5 animate-spin self-center text-primary" />}
                </div>
                )}
                {failed === r.id && <p className="mt-2 text-sm text-red-300">Não consegui gravar. Tente de novo.</p>}
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>

    <Card className="bg-card border-border">
      <CardHeader className="flex flex-row items-center justify-between gap-2 flex-wrap">
        <CardTitle className="text-foreground">📝 Correções dos Torcedores</CardTitle>
        <button
          onClick={() => setOnlyWrong((v) => !v)}
          className={`text-xs px-3 py-1 rounded-md border transition ${
            onlyWrong
              ? "bg-red-600/30 border-red-500/50 text-red-200"
              : "bg-white/5 border-white/10 text-white/70 hover:bg-white/10"
          }`}
        >
          {onlyWrong ? "Mostrar todas" : `⚠ Só erros (${wrongCount})`}
        </button>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : filtered.length === 0 ? (
          <div className="text-center text-muted-foreground py-12 italic">Nenhuma correção registrada.</div>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Torcedor</TableHead>
                
                <TableHead>Clube</TableHead>
                <TableHead>Campo</TableHead>
                <TableHead>De → Para</TableHead>
                <TableHead>Auditoria IA</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((r) => {
                const isWrong = r.ai_verdict === "rejected";
                return (
                <TableRow key={r.id} className={isWrong ? "bg-red-950/30" : ""}>
                  <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(r.created_at).toLocaleString("pt-BR")}
                  </TableCell>
                  <TableCell className="text-sm font-bold">{r.user_display_name || "—"}</TableCell>
                  
                  <TableCell className="text-sm">{r.clube_nome}</TableCell>
                  <TableCell className="text-xs">{fieldLabel(r.field_name)}</TableCell>
                  <TableCell className="text-xs">
                    {isRival(r.field_name) ? (
                      <span className="text-[#ff6200] font-bold">{r.suggested_value || "—"}</span>
                    ) : (
                      <>
                        <span className="text-white/50">{valueText(r.field_name, r.old_value)}</span>
                        <span className="text-white/30 mx-1">→</span>
                        <span className="text-[#ff6200] font-bold">{valueText(r.field_name, r.status === "applied" ? r.applied_value : r.suggested_value)}</span>
                      </>
                    )}
                    {r.ai_reasoning && (
                      <div className={`text-[10px] italic mt-0.5 ${isWrong ? "text-red-300" : "text-white/50"}`}>
                        {isWrong && "⚠ "}{r.ai_reasoning}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline" className={verdictColor(r.ai_verdict)}>
                      {verdictLabel(r.ai_verdict)}
                    </Badge>
                    <div className="mt-1 text-[11px] text-white/60 whitespace-nowrap">{STATUS_LABELS[r.status] || r.status}</div>
                  </TableCell>
                </TableRow>
              );})}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
    </div>
  );
}
