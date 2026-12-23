/**
 * [CAMINHO]: src/components/admin/PlacesPanel.tsx
 * [MÓDULO]: Cidades e bairros digitados fora da lista. O robô pesquisa e corrige sozinho; aqui só aparece o que ele não achou.
 */
import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

type Row = { user_id: string; nome: string; cidade: string; estado: string | null; pais: string | null; bairro: string | null; cidade_digitada: boolean; bairro_digitado: boolean };
type Data = { pesquisando: number; automaticos: number; conferir: Row[] };
const FIELD = "h-9 w-full min-w-0 rounded-lg border border-white/15 bg-transparent px-2 text-sm";

function Item({ row, onSaved }: { row: Row; onSaved: () => void }) {
  const [v, setV] = useState({ bairro: row.bairro ?? "", cidade: row.cidade, estado: row.estado ?? "", pais: row.pais ?? "Brasil" });
  const [state, setState] = useState<"" | "salvando" | string>("");
  const save = async () => {
    setState("salvando");
    const { error } = await (supabase as any).rpc("admin_corrigir_local", { p_user: row.user_id, p_cidade: v.cidade, p_estado: v.estado, p_pais: v.pais, p_bairro: v.bairro });
    if (error) return setState(`Não salvou: ${error.message}`);
    onSaved();
  };
  const input = (k: keyof typeof v, label: string, typed: boolean) => (
    <label className="min-w-0 text-xs text-muted-foreground">
      {label}{typed && <b className="text-primary"> (digitado)</b>}
      <input value={v[k]} maxLength={60} onChange={(e) => setV({ ...v, [k]: e.target.value })} className={FIELD} />
    </label>
  );
  return (
    <li className="border-t border-white/10 py-3">
      <p className="text-sm font-bold">{row.nome}</p>
      <div className="mt-2 grid grid-cols-2 gap-2 lg:grid-cols-4">
        {input("bairro", "Bairro", row.bairro_digitado)}
        {input("cidade", "Cidade", row.cidade_digitada)}
        {input("estado", "Estado", false)}
        {input("pais", "País", false)}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="button" onClick={save} disabled={state === "salvando" || !v.cidade.trim()} className="h-9 rounded-full bg-primary px-4 text-sm font-bold text-primary-foreground disabled:opacity-50">Salvar</button>
        <a href={`https://www.google.com/search?q=${encodeURIComponent(`bairro ${v.bairro} ${v.cidade} ${v.estado}`)}`} target="_blank" rel="noreferrer" className="flex h-9 items-center rounded-full border border-white/15 px-4 text-sm font-bold">Pesquisar no Google</a>
        {state && state !== "salvando" && <span className="text-xs text-destructive">{state}</span>}
      </div>
    </li>
  );
}

export default function PlacesPanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const { data: d, error: e } = await (supabase as any).rpc("admin_get_locais_digitados");
    if (e || !d) return setError(e?.message || "resposta inesperada do servidor");
    setError(null);
    setData(d as Data);
  }, []);
  useEffect(() => void load(), [load, refreshKey]);

  if (error) return <p className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive">Não consegui carregar os bairros digitados. Detalhe: {error}</p>;
  if (!data) return null;
  return (
    <section className="rounded-2xl border border-white/10 p-4" data-testid="locais-painel">
      <p className="text-xs font-black uppercase text-muted-foreground">Cidades e bairros digitados</p>
      <p className="mt-1 text-xs">O robô achou sozinho: <b>{data.automaticos}</b> · Pesquisando: <b>{data.pesquisando}</b> · Para você conferir: <b>{data.conferir.length}</b></p>
      {data.conferir.length > 0 && <ul className="mt-3">{data.conferir.map((r) => <Item key={r.user_id} row={r} onSaved={load} />)}</ul>}
    </section>
  );
}
