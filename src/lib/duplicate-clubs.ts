/**
 * [CAMINHO]: src/lib/duplicate-clubs.ts
 * [MÓDULO]: Fichas repetidas do cadastro (o mesmo clube gravado duas vezes). Nada é apagado: a repetida só deixa de
 * aparecer na busca e, no lugar dela, aparece a ficha certa. Quem já tem a repetida nas simpatias continua como está.
 */
const strip = (s: string | null | undefined) =>
  (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

/** nome da ficha repetida (sem acento) → id da ficha certa no clubes_cache */
const DUPLICATES: Record<string, number> = {
  "clube do remo": 27, // Remo
  "club atletico de madrid": 1682, // Atletico Madrid
  "america football club (rio de janeiro)": 654, // América RJ
  // A API dá o nome do Operário do Paraná ao de Campo Grande (2217, no cadastro "Operário-MS"): o nome é do paranaense
  "operario ferroviario": 37, // Operario-PR
};

/** Id da ficha certa quando o nome é de uma ficha repetida; senão null. */
export const duplicateOf = (name: string | null | undefined): number | null => DUPLICATES[strip(name)] ?? null;
