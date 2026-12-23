/** Estados do Brasil: sigla e nome. */
import { searchKey } from "@/lib/search-key";

export const UF_NAMES: Record<string, string> = {
  AC: "Acre", AL: "Alagoas", AP: "Amapá", AM: "Amazonas", BA: "Bahia", CE: "Ceará", DF: "Distrito Federal", ES: "Espírito Santo", GO: "Goiás",
  MA: "Maranhão", MT: "Mato Grosso", MS: "Mato Grosso do Sul", MG: "Minas Gerais", PA: "Pará", PB: "Paraíba", PR: "Paraná", PE: "Pernambuco",
  PI: "Piauí", RJ: "Rio de Janeiro", RN: "Rio Grande do Norte", RS: "Rio Grande do Sul", RO: "Rondônia", RR: "Roraima", SC: "Santa Catarina",
  SP: "São Paulo", SE: "Sergipe", TO: "Tocantins",
};

/** "Goiás", "goias", "GO", "BR-GO" e "State of Goiás" viram "GO". */
export function toUf(state?: string | null): string | null {
  const key = searchKey(state || "").replace(/^(br|state of|estado de|estado do|estado da) /, "");
  if (!key) return null;
  if (key === "federal district") return "DF";
  return Object.keys(UF_NAMES).find((uf) => uf.toLowerCase() === key || searchKey(UF_NAMES[uf]) === key) ?? null;
}
