/**
 * [CAMINHO]: src/components/inicio/TabelaCard.tsx
 * [MÓDULO]: Tabela resumida do campeonato principal no Início (mockup aprovado, tela 04): só os "times do radar" — o clube do
 * torcedor (laranja), o próximo adversário e os rivais que estão no mesmo campeonato — com J e P. "Tabela" abre a Página do clube,
 * onde a aba "Tabela" mostra a tabela completa (com o compartilhar). Dados: função league-standings (só leitura), igual à de antes.
 */
import { useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useOpenClub } from "@/hooks/useOpenClub";
import { pickMainCompetition } from "@/lib/main-competition";
import { norm } from "@/lib/rivalries";
import { clubDisplayName } from "@/lib/display-names";
import { cn } from "@/lib/utils";

type Standing = { position: number; name: string; teamId?: number; points: number; played?: number };
type Comp = { leagueId: number; leagueName: string; season: number; country?: string; standings: Standing[] };
export type RadarRow = { name: string; played: number; points: number; tag: "mine" | "opponent" | "rival" };

/** Escolhe as linhas do radar na tabela (o clube, o próximo adversário e os rivais, sem repetir), na ordem da tabela:
 *  quem tem mais pontos vem primeiro, seja ou não o clube do torcedor. */
export function radarRows(standings: Standing[], opts: { mine: { name: string; teamId?: number | null }; opponent?: { name: string; teamId?: number | null } | null; rivals: string[] }): RadarRow[] {
  const find = (n: string, id?: number | null) => standings.find((s) => (id && s.teamId === id) || norm(s.name) === norm(n));
  const picked: { s: Standing; tag: RadarRow["tag"] }[] = [];
  const seen = new Set<string>();
  const push = (s: Standing | undefined, tag: RadarRow["tag"]) => {
    if (!s || seen.has(s.name)) return;
    seen.add(s.name);
    picked.push({ s, tag });
  };
  push(find(opts.mine.name, opts.mine.teamId), "mine");
  if (opts.opponent) push(find(opts.opponent.name, opts.opponent.teamId), "opponent");
  for (const r of opts.rivals) push(find(r), "rival");
  return picked
    .sort((a, b) => (Number(b.s.points) || 0) - (Number(a.s.points) || 0) || a.s.position - b.s.position)
    .map(({ s, tag }) => ({ name: s.name, played: Number(s.played) || 0, points: Number(s.points) || 0, tag }));
}

/** "Goiano - 1" → "Goiano"; "Serie A" fica. */
export function leagueTitle(name: string) {
  return name.replace(/\s*-\s*\d+$/, "").trim();
}

export function TabelaCard({
  clubName,
  teamId,
  opponent,
  firstGameDate,
  firstGame,
  rivals,
  ready = true,
}: {
  /** false = o número do clube ainda está sendo descoberto: espera, para não consultar duas vezes. */
  ready?: boolean;
  clubName: string;
  teamId?: number | null;
  opponent?: { name: string; teamId?: number | null } | null;
  firstGameDate?: string | null;
  firstGame?: boolean;
  rivals: string[];
}) {
  const { t, language } = useTranslationApp();
  const { openClub } = useOpenClub();
  const key = `${clubName}|${teamId ?? ""}`;
  const [loaded, setLoaded] = useState<{ key: string; comp: Comp | null }>({ key: "", comp: null });
  // Só vale a tabela buscada para ESTE clube.
  const comp = loaded.key === key ? loaded.comp : null;

  useEffect(() => {
    if (!clubName || !ready) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await supabase.functions.invoke("league-standings", { body: teamId ? { clubName, teamId } : { clubName } });
        const c = pickMainCompetition((((data as any)?.competitions || []) as Comp[]).filter((x) => (x.standings?.length ?? 0) > 0));
        if (!off) setLoaded({ key, comp: c && c.standings?.length ? c : null });
      } catch {
        if (!off) setLoaded({ key, comp: null });
      }
    })();
    return () => {
      off = true;
    };
  }, [clubName, teamId, ready]);

  if (!comp) return null;
  const rows = radarRows(comp.standings, { mine: { name: clubName, teamId }, opponent, rivals });
  if (!rows.length) return null;
  const notStarted = comp.standings.every((s) => !(Number(s.played) > 0));
  const start = firstGameDate ? new Intl.DateTimeFormat(language, { day: "2-digit", month: "2-digit" }).format(new Date(firstGameDate)) : null;
  const title = `${leagueTitle(comp.leagueName)} ${comp.season}`;
  const tagText = (r: RadarRow) => (r.tag === "opponent" ? (firstGame ? t("inicio.first_opponent") : t("inicio.next_opponent")) : r.tag === "rival" ? t("inicio.rival") : null);
  const link = (cls: string, label: string) => (
    <button type="button" onClick={() => openClub({ name: clubName, api_id: teamId ?? null }, "tabela")} className={cn("text-[15px] font-semibold text-hc-orange-text lg:text-[17px]", cls)} data-testid="tabela-link">
      {label}
    </button>
  );

  return (
    <section data-testid="tabela-card">
      <div className="mb-3 flex items-center justify-between lg:hidden">
        <h2 className="font-display text-[26px] font-bold uppercase">{title}</h2>
        {link("", t("inicio.table_full"))}
      </div>
      <div className="rounded-card-lg border border-white/[.07] bg-hc-surface p-[18px] lg:h-full lg:p-8">
        <div className="mb-2 hidden items-center justify-between lg:flex">
          <h2 className="font-display text-[30px] font-bold uppercase">{title}</h2>
          {link("", t("inicio.table"))}
        </div>
        <p className="text-[15px] text-hc-muted lg:text-base">{notStarted && start ? t("inicio.starts_on", { date: start }) : t("inicio.radar_teams")}</p>
        <table className="mt-4 w-full text-left">
          <thead>
            <tr className="border-b border-white/[.07] text-[14px] text-hc-muted">
              <th className="pb-2 font-normal">{t("inicio.col_team")}</th>
              <th className="w-10 pb-2 text-center font-normal">{t("inicio.col_played")}</th>
              <th className="w-10 pb-2 text-center font-normal">{t("inicio.col_points")}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.name} className="border-b border-white/[.07] last:border-0" data-testid={`tabela-row-${r.tag}`}>
                <td className="py-4 text-[17px] lg:text-[19px]">
                  <span className={r.tag === "mine" ? "font-semibold text-hc-orange-text" : ""}>{clubDisplayName(r.name)}</span>
                  {tagText(r) && <span className="text-[13px] text-hc-muted lg:text-[15px]"> · {tagText(r)}</span>}
                </td>
                <td className="text-center text-[17px]">{r.played}</td>
                <td className={cn("text-center text-[17px]", r.tag === "mine" && "font-bold")}>{r.points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
