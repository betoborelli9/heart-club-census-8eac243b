/**
 * [CAMINHO]: src/lib/ranking-text.ts
 * [MÓDULO]: Monta o texto "votos por time" que o administrador copia e envia (WhatsApp, parceiro, torcedores).
 * Sempre do 1º ao último. Empate = mesma posição (como na página Ranking), em ordem alfabética.
 */
export type RankingLine = { club: string; votes: number };

const num = (n: number) => n.toLocaleString("pt-BR");
const votos = (n: number) => `${num(n)} ${n === 1 ? "voto" : "votos"}`;

export function buildRankingText(rows: RankingLine[], now: Date = new Date()): string {
  const sorted = [...rows].sort((a, b) => b.votes - a.votes || a.club.localeCompare(b.club, "pt-BR"));
  const total = sorted.reduce((sum, r) => sum + r.votes, 0);
  const zone = { timeZone: "America/Sao_Paulo" } as const;
  const day = now.toLocaleDateString("pt-BR", { ...zone, day: "2-digit", month: "2-digit", year: "numeric" });
  const time = now.toLocaleTimeString("pt-BR", { ...zone, hour: "2-digit", minute: "2-digit" });

  const lines = sorted.map((r) => {
    const position = 1 + sorted.filter((x) => x.votes > r.votes).length;
    const tie = sorted.filter((x) => x.votes === r.votes).length > 1;
    return `${position}º ${r.club}: ${votos(r.votes)}${tie ? " (empate)" : ""}`;
  });

  return [
    "*HEART CLUB: votos por time*",
    `Atualizado em ${day} às ${time}`,
    "",
    ...(lines.length ? lines : ["Ainda não há votos."]),
    "",
    `Total: ${votos(total)} em ${num(sorted.length)} ${sorted.length === 1 ? "time" : "times"}`,
    "Vote no seu time: www.votenoseutime.com.br",
  ].join("\n");
}
