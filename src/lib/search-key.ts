/** Chave de busca: sem acento, sem maiúscula; hífen, vírgula e apóstrofo viram espaço ("Anápolis - GO" = "anapolis go"). */
export const searchKey = (v: string) =>
  (v || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
