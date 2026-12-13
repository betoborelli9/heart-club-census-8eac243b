/**
 * [CAMINHO]: src/hooks/useInviteMessage.ts
 * [MÓDULO]: Escolha e texto do convite (neutro x mesmo time) para as telas que compartilham o link.
 * Começa SEMPRE no neutro (nunca cita clube sem o torcedor escolher). Sem time do coração, só existe o neutro.
 */
import { useMemo, useState } from "react";
import { useTranslationApp } from "@/hooks/useTranslationApp";
import { useUser } from "@/contexts/UserContext";
import { clubDisplayName } from "@/lib/display-names";
import { buildInviteText, type InviteKind } from "@/lib/invite-message";

export function useInviteMessage(clubName: string | null | undefined) {
  const { t } = useTranslationApp();
  const { profile } = useUser() as any;
  const [picked, setPicked] = useState<InviteKind>("neutral");
  const club = clubDisplayName(clubName || "") || "";
  const hasClub = club !== "";
  const kind: InviteKind = hasClub ? picked : "neutral";
  const name = profile?.nome_exibicao ?? null;
  const text = useMemo(() => buildInviteText(t as any, { kind, name, club }), [t, kind, name, club]);
  return { kind, setKind: setPicked, hasClub, text };
}
