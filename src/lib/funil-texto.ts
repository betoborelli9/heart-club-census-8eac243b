/**
 * [CAMINHO]: src/lib/funil-texto.ts
 * [MÓDULO]: Texto do quadro "Entradas no site" para o Beto enviar ao Muse: os dias que mais funcionaram e a lista
 * dia a dia. Só números somados: nunca nome, e-mail ou qualquer dado de torcedor.
 */
export type FunilDia = {
  dia: string;
  abriram: number;
  abriram_instagram: number;
  tocaram_time: number;
  tocaram_google: number;
  votaram: number;
};

const SEMANA = ["dom", "seg", "ter", "qua", "qui", "sex", "sáb"];
/** Dia com pouca gente dá porcentagem enganosa (1 de 2 = 50%): fica fora da lista de melhor aproveitamento. */
const MINIMO_PARA_PCT = 30;

export const pct = (a: number, b: number) => (b > 0 ? `${Math.round((a / b) * 100)}%` : "—");

export const fmtDia = (d: string) => {
  const [y, m, day] = d.split("-");
  return y && m && day ? `${day}/${m}` : d;
};

const comSemana = (d: string) => `${fmtDia(d)} (${SEMANA[new Date(`${d}T12:00:00Z`).getUTCDay()]})`;

/** Data de hoje em Brasília, AAAA-MM-DD (o banco separa os dias por esse fuso). */
export const hojeBrasilia = (agora = new Date()) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit" }).format(agora);

/** Só os últimos n dias do calendário, contando hoje (o dia mais antigo do banco pode vir pela metade). */
export function ultimosDias(rows: FunilDia[], n: number, hoje: string): FunilDia[] {
  const inicio = new Date(`${hoje}T12:00:00Z`);
  inicio.setUTCDate(inicio.getUTCDate() - (n - 1));
  const corte = inicio.toISOString().slice(0, 10);
  return rows.filter((r) => r.dia >= corte);
}

const soma = (rows: FunilDia[], k: Exclude<keyof FunilDia, "dia">) => rows.reduce((s, r) => s + r[k], 0);

export function textoParaMuse(rows: FunilDia[], hoje: string): string {
  const dias = [...rows].sort((a, b) => b.dia.localeCompare(a.dia));
  // hoje ainda não acabou: não entra na disputa de melhores dias
  const fechados = dias.filter((r) => r.dia !== hoje);
  const top = (valor: (r: FunilDia) => number) =>
    fechados.filter((r) => valor(r) > 0).sort((a, b) => valor(b) - valor(a) || b.dia.localeCompare(a.dia)).slice(0, 5);
  const lista = (rs: FunilDia[], linha: (r: FunilDia) => string) =>
    rs.length ? rs.map((r, i) => `${i + 1}. ${comSemana(r.dia)}: ${linha(r)}`) : ["Sem dados ainda."];

  const entraram = soma(dias, "abriram");
  const votaram = soma(dias, "votaram");
  return [
    "HEART CLUB: ENTRADAS NO SITE",
    `De ${fmtDia(dias[dias.length - 1]?.dia ?? hoje)} a ${fmtDia(dias[0]?.dia ?? hoje)}`,
    "",
    `Total: ${entraram} entraram (${soma(dias, "abriram_instagram")} pelo Instagram), ${votaram} votaram (${pct(votaram, entraram)}).`,
    "",
    "DIAS COM MAIS VOTOS",
    ...lista(top((r) => r.votaram), (r) => `${r.votaram} votos, ${r.abriram} entraram, ${r.abriram_instagram} pelo Instagram`),
    "",
    "DIAS COM MAIS GENTE DO INSTAGRAM",
    ...lista(top((r) => r.abriram_instagram), (r) => `${r.abriram_instagram} pelo Instagram, ${r.votaram} votos no dia`),
    "",
    `DIAS EM QUE MAIS GENTE QUE ENTROU VOTOU (com ${MINIMO_PARA_PCT} pessoas ou mais)`,
    ...lista(top((r) => (r.abriram >= MINIMO_PARA_PCT ? r.votaram / r.abriram : 0)), (r) => `${pct(r.votaram, r.abriram)} (${r.votaram} de ${r.abriram})`),
    "",
    "DIA A DIA",
    ...dias.map(
      (r) =>
        `${comSemana(r.dia)}${r.dia === hoje ? " até agora" : ""}: ${r.abriram} entraram, ${r.abriram_instagram} pelo Instagram, ` +
        `${r.tocaram_time} tocaram no time, ${r.tocaram_google} no Google, ${r.votaram} votaram (${pct(r.votaram, r.abriram)})`,
    ),
    "",
    "COMO LER",
    "Cada pessoa conta uma vez por dia em cada passo. \"Pelo Instagram\" é quem abriu o site dentro do aplicativo do Instagram. " +
      "Os votos são de todos que entraram no dia, não só de quem veio do Instagram.",
    "",
    "O QUE EU PRECISO",
    "Compare essas datas com o que eu postei e anunciei em cada dia. Diga o que mais funcionou, o que trouxe gente que não votou e o que devo repetir. " +
      "Não invente: se não souber o que foi postado num dia, me pergunte.",
  ].join("\n");
}
