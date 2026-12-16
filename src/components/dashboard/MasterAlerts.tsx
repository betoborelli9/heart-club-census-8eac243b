/**
 * [CAMINHO]: src/components/dashboard/MasterAlerts.tsx
 * [MÓDULO]: Pacote de alertas do Master Admin no topo do Dashboard (API-Football + Supabase,
 * Lovable, termômetros do banco). Só é montado quando o usuário é o Master (ver Dashboard.tsx);
 * o banco também recusa qualquer outra pessoa nas RPCs usadas aqui.
 * Os quadros ficam dentro de .cores-admin: verde/amarelo/vermelho nos indicativos (só o master vê; ver src/styles/cores-admin.css).
 * Cada alerta fica isolado: se um deles der erro ao desenhar, some sozinho e NUNCA derruba o Dashboard.
 */
import { Component, type ReactNode } from "react";
import { AdminAccessContext } from "@/contexts/AdminAccess";
import ApiHealthAlert from "@/components/dashboard/ApiHealthAlert";
import LovableCommitAlert from "@/components/dashboard/LovableCommitAlert";
import DbHealthThermometers from "@/components/dashboard/DbHealthThermometers";
import MasterEntryFunnel from "@/components/dashboard/MasterEntryFunnel";
import MasterVoteTotal from "@/components/dashboard/MasterVoteTotal";

class Isolated extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("[MasterAlerts] alerta falhou ao desenhar:", error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/** readOnly: o gestor vê os avisos e as contas, sem nenhum botão. */
export default function MasterAlerts({ readOnly = false }: { readOnly?: boolean }) {
  return (
    <AdminAccessContext.Provider value={!readOnly}>
    <div className="cores-admin contents" data-testid="master-alerts">
      <Isolated>
        <MasterVoteTotal />
      </Isolated>
      <Isolated>
        <ApiHealthAlert />
      </Isolated>
      <Isolated>
        <LovableCommitAlert />
      </Isolated>
      <Isolated>
        <MasterEntryFunnel />
      </Isolated>
      <Isolated>
        <DbHealthThermometers />
      </Isolated>
    </div>
    </AdminAccessContext.Provider>
  );
}
