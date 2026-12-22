/**
 * [CAMINHO]: src/lib/profile-completion.ts
 * [MÓDULO]: "Complete o seu censo" — o que falta no perfil do torcedor e quanto já está completo.
 * O voto já vale 20% (é a primeira resposta do censo). Os outros 20% cada: onde mora, nascimento, gênero e profissão.
 * Bairro e WhatsApp são opcionais e NÃO entram na conta. Mesma regra do relatório do Admin (admin_get_fan_journey).
 */
export type CensusStep = "territorio" | "nascimento_genero" | "profissao";
export const CENSUS_STEPS: CensusStep[] = ["territorio", "nascimento_genero", "profissao"];

export type CensusProfile = {
  address_confirmed?: boolean | null;
  data_nascimento?: string | null;
  genero?: string | null;
  profissao?: string | null;
  telefone?: string | null;
};

const filled = (v: unknown) => !!v && !!String(v).trim();

export function censusStatus(p: CensusProfile | null | undefined) {
  const birth = filled(p?.data_nascimento);
  const gender = filled(p?.genero);
  const done: Record<CensusStep, boolean> = {
    territorio: p?.address_confirmed === true,
    nascimento_genero: birth && gender,
    profissao: filled(p?.profissao),
  };
  const answers = [true, done.territorio, birth, gender, done.profissao]; // o primeiro é o voto
  const missing = CENSUS_STEPS.filter((s) => !done[s]);
  return {
    done,
    missing,
    complete: missing.length === 0,
    percent: Math.round((answers.filter(Boolean).length / answers.length) * 100),
    hasPhone: filled(p?.telefone),
  };
}

/** A tela abre sozinha UMA vez por torcedor neste aparelho; depois fica só o convite no Início. */
const seenKey = (userId: string) => `hc_censo_visto_${userId}`;

export function markCensusSeen(userId: string) {
  try {
    localStorage.setItem(seenKey(userId), String(Date.now()));
  } catch {
    /* sem armazenamento */
  }
}

/** Sem armazenamento no aparelho responde "já viu": nunca prende o torcedor num vai e volta. */
export function censusSeen(userId: string): boolean {
  try {
    if (localStorage.getItem(seenKey(userId))) return true;
    localStorage.setItem("hc_censo_teste", "1");
    localStorage.removeItem("hc_censo_teste");
    return false;
  } catch {
    return true;
  }
}
