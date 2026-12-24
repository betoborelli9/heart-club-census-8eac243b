/**
 * [CAMINHO]: src/components/FanCityFiller.tsx
 * [MÓDULO]: Quem já votou e está SEM cidade: ao entrar no site ou no app, a cidade é descoberta pela internet e gravada,
 * sem mostrar nada na tela. Quem já tem cidade não é consultado nem tocado.
 * - A cidade fica como provável: não marca "confirmada" (a pergunta "Você mora em…?" da ficha é que confirma).
 * - Nunca mexe em cidade confirmada (trava em saveProbableCity) e nunca roda para o Master nem no teste dele.
 */
import { useEffect } from "react";
import { useUser } from "@/contexts/UserContext";
import { captureIpAudit } from "@/lib/address";
import { isMasterEmail } from "@/lib/master";
import { saveProbableCity } from "@/lib/probable-city";

const tried = new Set<string>(); // uma tentativa por visita

export default function FanCityFiller() {
  const { realUser, profile, hasVoted, isAuthReady, isLoading, simActive } = useUser();
  const id = realUser?.id;
  const needs = isAuthReady && !isLoading && !simActive && hasVoted && !!id && !!profile && profile.id === id && !profile.address_confirmed && !profile.cidade?.trim() && !isMasterEmail(realUser?.email);

  useEffect(() => {
    if (!needs || !id || tried.has(id)) return;
    if (window.location.pathname === "/completar-perfil") return; // lá a própria pergunta da cidade já grava
    tried.add(id);
    void captureIpAudit().then((geo) => saveProbableCity(id, geo));
  }, [needs, id]);

  return null;
}
