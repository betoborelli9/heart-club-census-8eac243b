/**
 * [CAMINHO]: src/lib/display-names.ts
 * [MÓDULO]: Como os nomes APARECEM na tela (bugs #23 e #25 de heartclub-design/BUGS-E-MELHORIAS.md).
 * O cadastro e a API de futebol guardam muitos nomes sem acento ("Goias", "Sao Paulo", "Vasco DA Gama") e o país em inglês
 * ("Brazil"). Aqui só se troca o TEXTO MOSTRADO: o nome gravado no banco, nos votos e nas buscas continua o mesmo.
 */

const strip = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();

import { countryNameToIso2 } from "@/lib/country-iso";

/** nome sem acento (como vem do cadastro/API) → nome escrito certo */
const CLUB_NAMES: Record<string, string> = {
  goias: "Goiás",
  "goias ec": "Goiás",
  "sao paulo": "São Paulo",
  "sao paulo fc": "São Paulo",
  "vasco da gama": "Vasco da Gama",
  gremio: "Grêmio",
  "gremio novorizontino": "Grêmio Novorizontino",
  "atletico goianiense": "Atlético-GO",
  "atletico mineiro": "Atlético-MG",
  "atletico-mg": "Atlético-MG",
  "atletico-go": "Atlético-GO",
  "athletico paranaense": "Athletico-PR",
  "atletico paranaense": "Athletico-PR",
  "america mineiro": "América-MG",
  "america-mg": "América-MG",
  ceara: "Ceará",
  avai: "Avaí",
  criciuma: "Criciúma",
  cuiaba: "Cuiabá",
  vitoria: "Vitória",
  parana: "Paraná",
  nautico: "Náutico",
  "nautico recife": "Náutico Recife",
  uberlandia: "Uberlândia",
  "sao jose": "São José",
  "sao raimundo": "São Raimundo",
  "america-rn": "América-RN",
  "union espanola": "Unión Española",
  "sampaio correa": "Sampaio Corrêa",
  "operario-pr": "Operário-PR",
  anapolis: "Anápolis",
  goianesia: "Goianésia",
  "goiania ec": "Goiânia EC",
  "atletico madrid": "Atlético de Madrid",
  "atletico de madrid": "Atlético de Madrid",
  "cerro porteno": "Cerro Porteño",
  penarol: "Peñarol",
  fenerbahce: "Fenerbahçe",
  besiktas: "Beşiktaş",
};

const SMALL_WORDS = new Set(["da", "de", "do", "das", "dos", "e"]);

/** Nome do clube para mostrar: com acento e com "da/de/do" minúsculos ("Vasco DA Gama" → "Vasco da Gama"). */
export function clubDisplayName(name: string | null | undefined): string {
  const raw = (name ?? "").trim();
  if (!raw) return "";
  const known = CLUB_NAMES[strip(raw)];
  if (known) return known;
  return raw
    .split(" ")
    .map((w, i) => (i > 0 && SMALL_WORDS.has(w.toLowerCase()) ? w.toLowerCase() : w))
    .join(" ");
}

const UF: Record<string, string> = {
  acre: "AC", alagoas: "AL", amapa: "AP", amazonas: "AM", bahia: "BA", ceara: "CE", "distrito federal": "DF",
  "espirito santo": "ES", goias: "GO", maranhao: "MA", "mato grosso": "MT", "mato grosso do sul": "MS",
  "minas gerais": "MG", para: "PA", paraiba: "PB", parana: "PR", pernambuco: "PE", piaui: "PI",
  "rio de janeiro": "RJ", "rio grande do norte": "RN", "rio grande do sul": "RS", rondonia: "RO", roraima: "RR",
  "santa catarina": "SC", "sao paulo": "SP", sergipe: "SE", tocantins: "TO",
};

const COUNTRY_PT: Record<string, string> = { brazil: "Brasil", brasil: "Brasil", br: "Brasil" };

/** Nome do país em português ("Brazil" / "BRAZIL" / "BR" → "Brasil"); outros países ficam como vieram. */
export function countryDisplayName(country: string | null | undefined): string {
  const raw = (country ?? "").trim();
  const known = COUNTRY_PT[strip(raw)];
  if (known) return known;
  // Qualquer outro país: nome em português pelo código ISO (France → França, Norway → Noruega)
  const iso = countryNameToIso2(raw);
  if (iso) {
    try {
      const pt = new Intl.DisplayNames(["pt-BR"], { type: "region" }).of(iso.toUpperCase());
      if (pt && pt !== iso.toUpperCase()) return pt;
    } catch {
      /* navegador sem Intl.DisplayNames: fica o nome original */
    }
  }
  return raw;
}

/**
 * Cidade para mostrar. No Brasil: "Goiânia, Goiás, Brazil" → "Goiânia, GO" (como no mockup). Fora do Brasil, só traduz o país.
 * Aceita o texto já montado ("cidade, estado, país") que vem do cadastro de clubes.
 */
export function placeDisplay(location: string | null | undefined): string {
  const parts = (location ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  if (!parts.length) return "";
  const last = strip(parts[parts.length - 1]);
  if (COUNTRY_PT[last]) {
    const rest = parts.slice(0, -1);
    if (rest.length >= 2) {
      const uf = UF[strip(rest[rest.length - 1])] ?? (rest[rest.length - 1].length === 2 ? rest[rest.length - 1].toUpperCase() : null);
      if (uf) return `${rest.slice(0, -1).join(", ")}, ${uf}`;
    }
    if (rest.length === 1) return `${rest[0]}, Brasil`;
    return "Brasil";
  }
  // "Goiânia, Goiás" (sem país) também vira "Goiânia, GO" quando o fim é um estado do Brasil
  if (parts.length >= 2 && UF[last]) return `${parts.slice(0, -1).join(", ")}, ${UF[last]}`;
  return parts.join(", ");
}

/** "1 voto" / "2 votos" (bug #22). */
export function plural(n: number, one: string, many: string): string {
  return `${n.toLocaleString("pt-BR")} ${Math.abs(n) === 1 ? one : many}`;
}

/** Estado do Brasil por extenso ou sigla → sigla ("Goiás" → "GO", "go" → "GO"). Desconhecido: devolve como veio. */
export function stateUF(state: string | null | undefined): string {
  const raw = (state ?? "").trim();
  if (!raw) return "";
  if (raw.length === 2) return raw.toUpperCase();
  return UF[strip(raw)] ?? raw;
}

/** "Aparecida de Goiânia" + "Goiás" → "Aparecida de Goiânia, GO". */
export function cityUF(city: string | null | undefined, state: string | null | undefined): string {
  return [String(city ?? "").trim(), stateUF(state)].filter(Boolean).join(", ");
}
