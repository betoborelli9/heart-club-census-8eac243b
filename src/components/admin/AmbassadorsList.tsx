/**
 * [CAMINHO]: src/components/admin/AmbassadorsList.tsx
 * [MÓDULO]: Aba "Embaixadores" do Admin: todos os embaixadores (a partir de 1 voto), com o time do coração de cada um e
 * quantas pessoas votaram pelo link, para chamar cada um nas postagens.
 */
import { useCallback, useEffect, useState } from "react";
import { Loader2, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { supabase } from "@/integrations/supabase/client";
import { clubDisplayName } from "@/lib/display-names";

type Row = { nome: string; clube: string | null; cidade: string | null; votos: number };

export default function AmbassadorsList() {
  const [rows, setRows] = useState<Row[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    setRows(null);
    setFailed(false);
    try {
      const { data, error } = await (supabase as any).rpc("admin_embaixadores");
      if (error || !Array.isArray(data)) return setFailed(true);
      setRows(data as Row[]);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (failed)
    return (
      <div className="space-y-3">
        <p className="text-sm font-bold text-destructive">Não consegui buscar os embaixadores agora.</p>
        <Button variant="outline" onClick={() => void load()}>Tentar de novo</Button>
      </div>
    );

  if (!rows)
    return (
      <div className="flex justify-center py-10">
        <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Buscando os embaixadores" />
      </div>
    );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          {rows.length} {rows.length === 1 ? "embaixador" : "embaixadores"}. O número é quantas pessoas votaram pelo link de cada um.
        </p>
        <Button variant="outline" size="sm" onClick={() => void load()}>
          <RefreshCw className="mr-2 h-4 w-4" aria-hidden /> Atualizar
        </Button>
      </div>
      <Card className="overflow-hidden border-border bg-card">
        <Table>
          <TableHeader>
            <TableRow className="border-border bg-muted/20">
              <TableHead>Embaixador</TableHead>
              <TableHead>Time do coração</TableHead>
              <TableHead className="text-right">Votos pelo link</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map((r, i) => (
              <TableRow key={`${r.nome}-${i}`} data-testid="ambassador-row">
                <TableCell>
                  <p className="text-sm font-bold">{r.nome}</p>
                  {r.cidade && <p className="text-xs text-muted-foreground">{r.cidade}</p>}
                </TableCell>
                <TableCell className="text-sm font-bold text-primary">{r.clube ? clubDisplayName(r.clube) : "Ainda não votou"}</TableCell>
                <TableCell className="text-right text-lg font-black tabular-nums">{r.votos}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
        {rows.length === 0 && <p className="p-6 text-center text-sm text-muted-foreground">Ainda não há embaixadores.</p>}
      </Card>
    </div>
  );
}
