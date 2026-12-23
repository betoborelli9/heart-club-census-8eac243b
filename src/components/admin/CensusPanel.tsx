/**
 * [CAMINHO]: src/components/admin/CensusPanel.tsx
 * [MÓDULO]: Painel do censo no Relatório dos torcedores (só dono e gestor, só números somados):
 * profissões por área e escolaridade (com a base de quem respondeu) e quantos completam a ficha antes e depois da escolaridade.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { CENSUS_ALL_STEPS, EDUCATION_LEVELS } from "@/lib/profile-completion";

/** Retrato de 23/12/2026, antes da ficha nova: quem abriu /completar-perfil e quem respondeu as 3 perguntas obrigatórias da época. */
export const BEFORE = { opened: 34, completed: 11 };
const MIN_SAMPLE = 30; // menos gente que isso não dá para concluir nada
const BIG_DROP = 5; // pontos percentuais

type Item = { nome: string; n: number };
export type Panel = {
  total: number;
  areas: Item[];
  escolaridade: Item[];
  medindo_desde: string | null;
  novos: number;
  novos_tres: number;
  novos_todas: number;
  etapas: { etapa: string; viu: number; respondeu: number; pulou: number }[];
};

const STEP: Record<string, string> = { territorio: "1. Cidade e bairro", nascimento_genero: "2. Nascimento e gênero", profissao: "3. Profissão", escolaridade: "4. Escolaridade", whatsapp: "5. WhatsApp (opcional)" };
const LEVEL: Record<string, string> = { fundamental: "Fundamental", medio: "Médio", tecnico: "Técnico", superior_incompleto: "Superior incompleto", superior_completo: "Superior completo", pos_graduacao: "Pós-graduação" };
const pct = (n: number, d: number) => (d ? Math.round((n / d) * 100) : 0);

/** Aviso da escolaridade: compara a conclusão de antes com a de agora, já contando a pergunta nova. */
export function verdict(p: Panel): { kind: "poucos" | "caiu" | "ok"; text: string } {
  const before = pct(BEFORE.completed, BEFORE.opened);
  const now = pct(p.novos_todas, p.novos);
  if (p.novos < MIN_SAMPLE) return { kind: "poucos", text: `Ainda é cedo para comparar: ${p.novos} torcedores abriram a ficha nova. Com ${MIN_SAMPLE} já dá para olhar.` };
  if (before - now >= BIG_DROP) return { kind: "caiu", text: `ATENÇÃO: a conclusão caiu de ${before}% para ${now}%. Decida se a escolaridade continua.` };
  return { kind: "ok", text: `A conclusão está em ${now}% (antes: ${before}%). A escolaridade não derrubou a ficha.` };
}

function Bars({ title, items, total, label }: { title: string; items: Item[]; total: number; label?: (k: string) => string }) {
  const base = items.reduce((s, i) => s + i.n, 0);
  return (
    <div className="rounded-2xl border border-white/10 p-4">
      <p className="text-xs font-black uppercase text-muted-foreground">{title}</p>
      <p className="mt-1 text-xs" data-testid="censo-base">Base: {base} de {total} torcedores responderam ({pct(base, total)}%)</p>
      <div className="mt-3 space-y-2">
        {items.map((i) => (
          <div key={i.nome}>
            <p className="flex justify-between gap-2 text-xs"><span className="font-bold">{label ? label(i.nome) : i.nome}</span><span>{i.n} ({pct(i.n, base)}%)</span></p>
            <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full bg-primary" style={{ width: `${pct(i.n, base)}%` }} /></div>
          </div>
        ))}
        {!items.length && <p className="text-xs text-muted-foreground">Ninguém respondeu ainda.</p>}
      </div>
    </div>
  );
}

export default function CensusPanel({ refreshKey }: { refreshKey: number }) {
  const [data, setData] = useState<Panel | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    void (supabase as any).rpc("admin_get_censo_painel").then(({ data: d, error: e }: any) => {
      if (!alive) return;
      if (e || !d) return setError(e?.message || "resposta inesperada do servidor");
      setError(null);
      setData(d as Panel);
    });
    return () => {
      alive = false;
    };
  }, [refreshKey]);

  if (error) return <p className="rounded-xl border border-destructive/40 p-3 text-sm text-destructive">Não consegui carregar o painel do censo. Detalhe: {error}</p>;
  if (!data) return null;
  const v = verdict(data);
  // na ordem dos botões, não por quantidade
  const levels = [...data.escolaridade].sort((a, b) => EDUCATION_LEVELS.indexOf(a.nome as any) - EDUCATION_LEVELS.indexOf(b.nome as any));

  return (
    <section className="grid gap-3 lg:grid-cols-3" data-testid="censo-painel">
      <Bars title="Profissões por área" items={data.areas} total={data.total} />
      <Bars title="Escolaridade" items={levels} total={data.total} label={(k) => LEVEL[k] ?? k} />
      <div className="rounded-2xl border border-white/10 p-4">
        <p className="text-xs font-black uppercase text-muted-foreground">Quantos completam a ficha</p>
        <div className="mt-2 space-y-1 text-xs">
          <p>Antes (3 perguntas): <b>{BEFORE.completed} de {BEFORE.opened} ({pct(BEFORE.completed, BEFORE.opened)}%)</b></p>
          <p>Agora, as mesmas 3 perguntas: <b>{data.novos_tres} de {data.novos} ({pct(data.novos_tres, data.novos)}%)</b></p>
          <p>Agora, com a escolaridade: <b>{data.novos_todas} de {data.novos} ({pct(data.novos_todas, data.novos)}%)</b></p>
        </div>
        <p className={`mt-3 rounded-lg border p-2 text-xs font-bold ${v.kind === "caiu" ? "border-destructive/50 text-destructive" : "border-white/10"}`} data-testid="censo-aviso">{v.text}</p>
        <table className="mt-3 w-full text-left text-xs">
          <thead className="text-muted-foreground"><tr><th className="py-1">Etapa</th><th>Viram</th><th>Responderam</th><th>Pularam</th></tr></thead>
          <tbody>
            {CENSUS_ALL_STEPS.map((id) => {
              const e = data.etapas.find((x) => x.etapa === id);
              return <tr key={id} className="border-t border-white/5"><td className="py-1 font-bold">{STEP[id]}</td><td>{e?.viu ?? 0}</td><td>{e?.respondeu ?? 0}</td><td>{e?.pulou ?? 0}</td></tr>;
            })}
          </tbody>
        </table>
        <p className="mt-2 text-xs text-muted-foreground">Chegaram ao fim: {data.etapas.find((x) => x.etapa === "fim")?.viu ?? 0}</p>
      </div>
    </section>
  );
}
