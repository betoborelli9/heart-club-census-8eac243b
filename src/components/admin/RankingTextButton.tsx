/**
 * [CAMINHO]: src/components/admin/RankingTextButton.tsx
 * [MÓDULO]: Botão do painel Admin que mostra quantos votos cada time tem (ranking real, sem votos de teste)
 * em um texto pronto para copiar com um clique. Busca os números na hora em que é aberto.
 */
import { useRef, useState } from "react";
import { Check, Copy, ListOrdered, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { buildRankingText } from "@/lib/ranking-text";

export default function RankingTextButton() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [tests, setTests] = useState(0);
  const [failed, setFailed] = useState(false);
  const [copied, setCopied] = useState<"ok" | "manual" | null>(null);
  const box = useRef<HTMLTextAreaElement>(null);
  const request = useRef(0);

  const load = async () => {
    const mine = ++request.current;
    setOpen(true);
    setText("");
    setTests(0);
    setFailed(false);
    setCopied(null);
    try {
      const { data, error } = await (supabase as any).rpc("admin_ranking_real");
      if (mine !== request.current) return;
      if (error || !Array.isArray(data?.clubes)) return setFailed(true);
      setText(buildRankingText(data.clubes.map((r: any) => ({ club: String(r.club), votes: Number(r.votes) }))));
      setTests(Number(data.testes_fora) || 0);
    } catch {
      if (mine === request.current) setFailed(true);
    }
  };

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied("ok");
    } catch {
      // navegador sem permissão de cópia: deixa o texto selecionado
      box.current?.focus();
      box.current?.select();
      setCopied("manual");
    }
  };

  return (
    <>
      <Button size="sm" className="gap-1 btn-orange-gradient" onClick={() => void load()}>
        <ListOrdered className="h-4 w-4" aria-hidden /> Votos por time
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Votos por time</DialogTitle>
            <DialogDescription>Ranking real no mundo todo, do 1º ao último. Só entram votos aprovados.</DialogDescription>
          </DialogHeader>

          {failed ? (
            <div className="space-y-3">
              <p className="text-sm font-bold text-destructive">Não consegui buscar os votos agora.</p>
              <Button variant="outline" onClick={() => void load()}>Tentar de novo</Button>
            </div>
          ) : !text ? (
            <div className="flex justify-center py-8">
              <Loader2 className="h-8 w-8 animate-spin text-primary" aria-label="Contando os votos" />
            </div>
          ) : (
            <div className="space-y-3">
              <Button className="w-full gap-2 btn-orange-gradient" onClick={() => void copy()}>
                {copied === "ok" ? <Check className="h-4 w-4" aria-hidden /> : <Copy className="h-4 w-4" aria-hidden />}
                {copied === "ok" ? "Copiado!" : "Copiar texto"}
              </Button>
              {copied === "manual" && <p className="text-sm text-muted-foreground">O texto está selecionado: toque em "Copiar" no seu aparelho.</p>}
              <textarea
                ref={box}
                readOnly
                value={text}
                aria-label="Texto com os votos por time"
                className="h-[50vh] w-full resize-none rounded-xl border border-border bg-background p-3 text-sm leading-6 text-foreground"
              />
              {tests > 0 && (
                <p className="text-xs text-muted-foreground">
                  {tests.toLocaleString("pt-BR")} {tests === 1 ? "voto de teste ficou" : "votos de teste ficaram"} de fora desta lista.
                </p>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
