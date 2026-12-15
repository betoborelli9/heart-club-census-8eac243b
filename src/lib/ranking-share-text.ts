/**
 * [CAMINHO]: src/lib/ranking-share-text.ts
 * [MÓDULO]: Texto do botão "Copiar ranking" da página Ranking: quem está na frente, pronto para colar no grupo.
 * Mostra só o que a tela mostra: quando os números de votos estão escondidos, entra só a porcentagem.
 */
export type ShareRankRow = { club: string; votes: number };

export type RankingShareLabels = {
  /** Cabeçalho, ex.: "HEART CLUB · Ranking global". */
  head: string;
  /** Chamada final, ex.: "Vote no seu time: www.votenoseutime.com.br". */
  cta: string;
  /** "empate" */
  tie: string;
  /** "1.234 votos" */
  votes: (count: number) => string;
};

/**
 * @param rows        lista na ordem da tela (1º ao último)
 * @param limit       quantos times entram no texto
 * @param showNumbers a tela mostra a quantidade de votos?
 * @param pct         porcentagem do time ("23%") ou null
 * @param name        nome do time como a tela mostra
 */
export function buildRankingShareText(opts: {
  rows: ShareRankRow[];
  limit: number;
  showNumbers: boolean;
  pct: (votes: number) => string | null;
  name: (club: string) => string;
  labels: RankingShareLabels;
}): string {
  const { rows, limit, showNumbers, pct, name, labels } = opts;
  const lines = rows.slice(0, limit).map((r) => {
    const position = 1 + rows.filter((x) => x.votes > r.votes).length;
    const tie = rows.some((x) => x !== r && x.votes === r.votes);
    const numbers = [showNumbers ? labels.votes(r.votes) : null, pct(r.votes)].filter(Boolean).join(" · ");
    return `${position}º ${name(r.club)}${numbers ? ` — ${numbers}` : ""}${tie ? ` (${labels.tie})` : ""}`;
  });
  return [`*${labels.head}*`, "", ...lines, "", labels.cta].join("\n");
}
