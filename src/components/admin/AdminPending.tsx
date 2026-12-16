/**
 * [CAMINHO]: src/components/admin/AdminPending.tsx
 * [MÓDULO]: Aba "Pendentes": cada voto suspeito esperando decisão, ao lado dos votos parecidos (mesmo IP ou aparelho).
 * Enquanto está aqui o voto não conta no ranking. Aprovar ou recusar tira da fila.
 */
import { useCallback, useEffect, useState } from "react";
import { Check, CheckCircle2, Loader2, RefreshCw, XOctagon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { clubDisplayName } from "@/lib/display-names";

type Other = { id: string; nome: string | null; email: string | null; clube: string; quando: string; status: string | null; mesmo_ip: boolean; mesmo_aparelho: boolean };
type Pending = { id: string; nome: string | null; email: string | null; clube: string; quando: string; motivo: string | null; iguais: Other[] };

const when = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

const STATUS: Record<string, string> = { aprovado: "Aprovado", recusado: "Recusado", pendente: "Também pendente" };

function Voter({ nome, email, clube, quando }: { nome: string | null; email: string | null; clube: string; quando: string }) {
  return (
    <div className="min-w-0">
      <p className="text-sm font-black uppercase">{nome || "Sem nome"}</p>
      <p className="break-all text-xs text-muted-foreground">{email || "sem e-mail"}</p>
      <p className="text-sm font-bold text-primary">{clubDisplayName(clube)}</p>
      <p className="text-xs text-muted-foreground">votou em {when(quando)}</p>
    </div>
  );
}

export default function AdminPending({ onCount }: { onCount?: (n: number) => void }) {
  const [rows, setRows] = useState<Pending[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const { toast } = useToast();

  const load = useCallback(async () => {
    setFailed(false);
    try {
      const { data, error } = await (supabase as any).rpc("admin_votos_pendentes");
      if (error || !Array.isArray(data)) return setFailed(true);
      setRows(data as Pending[]);
      onCount?.(data.length);
    } catch {
      setFailed(true);
    }
  }, [onCount]);

  useEffect(() => {
    void load();
  }, [load]);

  const decide = async (id: string, approve: boolean) => {
    setBusy(id);
    const { error } = await (supabase as any).rpc(approve ? "admin_approve_vote" : "admin_reject_vote", { p_voto_id: id });
    setBusy(null);
    if (error) {
      toast({ variant: "destructive", title: "Não deu certo", description: error.message });
      return;
    }
    toast({ title: approve ? "Voto aprovado: já conta no ranking." : "Voto recusado: não conta." });
    await load();
  };

  if (failed)
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-destructive">Não consegui buscar os votos pendentes agora.</p>
        <Button variant="outline" onClick={() => void load()}>Tentar de novo</Button>
      </div>
    );

  if (!rows)
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Buscando os votos pendentes" />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {rows.length === 0 ? "" : `${rows.length} ${rows.length === 1 ? "voto esperando" : "votos esperando"} a sua decisão. Enquanto isso, não conta no ranking.`}
        </p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Atualizar
        </Button>
      </div>

      {rows.length === 0 && (
        <Card className="flex flex-col items-center gap-2 border-border bg-card p-10 text-center" data-testid="pending-empty">
          <CheckCircle2 className="h-10 w-10 text-green-500" aria-hidden />
          <p className="text-base font-bold">Nenhum voto esperando você.</p>
          <p className="text-sm text-muted-foreground">Todos os votos estão contando.</p>
        </Card>
      )}

      {rows.map((v) => (
        <Card key={v.id} className="border-red-600 bg-card p-4" data-testid="pending-case">
          <div className="grid gap-4 md:grid-cols-2">
            <div className="rounded-lg border border-red-600/60 bg-red-600/10 p-3" data-testid="pending-new">
              <p className="mb-2 text-xs font-black uppercase text-red-500">Voto novo, esperando você</p>
              <Voter {...v} />
              <div className="mt-3 flex flex-wrap gap-2">
                <Button size="sm" className="gap-1 bg-green-600 text-white hover:bg-green-700" disabled={busy === v.id} onClick={() => void decide(v.id, true)}>
                  <Check className="h-4 w-4" aria-hidden /> Aprovar
                </Button>
                <Button size="sm" variant="destructive" className="gap-1" disabled={busy === v.id} onClick={() => void decide(v.id, false)}>
                  <XOctagon className="h-4 w-4" aria-hidden /> Recusar
                </Button>
              </div>
            </div>
            <div className="rounded-lg border border-red-600/30 p-3" data-testid="pending-others">
              <p className="mb-2 text-xs font-black uppercase text-red-500">Parecido com {v.iguais.length === 1 ? "este voto" : "estes votos"}</p>
              {v.iguais.length === 0 && <p className="text-sm text-muted-foreground">{v.motivo || "O outro voto não está mais na lista."}</p>}
              <ul className="space-y-3">
                {v.iguais.map((o) => (
                  <li key={o.id} className="border-b border-border pb-3 last:border-0 last:pb-0">
                    <Voter {...o} />
                    <p className="mt-1 text-xs font-bold text-red-500">
                      {[o.mesmo_ip && "mesmo IP (mesma internet)", o.mesmo_aparelho && "mesmo aparelho", o.status && STATUS[o.status]].filter(Boolean).join(" · ")}
                    </p>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      ))}
    </div>
  );
}
