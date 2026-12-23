/**
 * [CAMINHO]: src/lib/profile-completion.ts
 * [MÓDULO]: "Complete o seu censo" — o que falta no perfil do torcedor.
 * São 5 etapas de 20% cada: onde mora, nascimento + gênero, profissão, escolaridade e WhatsApp (opcional, por último).
 * `complete` = as 4 primeiras respondidas; o bairro e o WhatsApp nunca seguram ninguém.
 */
export type CensusStep = "territorio" | "nascimento_genero" | "profissao" | "escolaridade";
export type CensusStepId = CensusStep | "whatsapp";
export const CENSUS_STEPS: CensusStep[] = ["territorio", "nascimento_genero", "profissao", "escolaridade"];
export const CENSUS_ALL_STEPS: CensusStepId[] = [...CENSUS_STEPS, "whatsapp"];
export const EDUCATION_LEVELS = ["fundamental", "medio", "tecnico", "superior_incompleto", "superior_completo", "pos_graduacao"] as const;

export type CensusProfile = {
  address_confirmed?: boolean | null;
  data_nascimento?: string | null;
  genero?: string | null;
  profissao?: string | null;
  escolaridade?: string | null;
  telefone?: string | null;
};

const filled = (v: unknown) => !!v && !!String(v).trim();

export function censusStatus(p: CensusProfile | null | undefined) {
  const done: Record<CensusStep, boolean> = {
    territorio: p?.address_confirmed === true,
    nascimento_genero: filled(p?.data_nascimento) && filled(p?.genero),
    profissao: filled(p?.profissao),
    escolaridade: filled(p?.escolaridade),
  };
  const hasPhone = filled(p?.telefone);
  const missing = CENSUS_STEPS.filter((s) => !done[s]);
  return {
    done,
    missing,
    complete: missing.length === 0,
    percent: stepsPercent(CENSUS_STEPS.length - missing.length + (hasPhone ? 1 : 0)),
    hasPhone,
  };
}

/** Todas as etapas têm o mesmo peso. */
export const stepsPercent = (steps: number) => Math.round((steps / CENSUS_ALL_STEPS.length) * 100);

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
