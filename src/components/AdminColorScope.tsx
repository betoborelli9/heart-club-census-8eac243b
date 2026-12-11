/**
 * [CAMINHO]: src/components/AdminColorScope.tsx
 * [MÓDULO]: Cores dos indicativos nas telas que só o administrador abre (/admin, /admin/*, /admin-ingestion, /master/*, /debug-api).
 * Nessas rotas a página inteira ganha a classe .cores-admin (inclusive janelas e avisos que abrem por cima),
 * e verde/amarelo/vermelho voltam às cores originais. Nas telas do torcedor nada muda: sem cor de rival.
 * Ver src/styles/cores-admin.css.
 */
import { useLayoutEffect } from "react";
import { useLocation } from "react-router-dom";

export const ADMIN_COLOR_CLASS = "cores-admin";

export function isAdminColorPath(pathname: string): boolean {
  return /^\/(admin|admin-ingestion|master|debug-api)(\/|$)/.test(pathname);
}

export default function AdminColorScope() {
  const { pathname } = useLocation();
  const on = isAdminColorPath(pathname);
  useLayoutEffect(() => {
    if (!on) return;
    const root = document.documentElement;
    root.classList.add(ADMIN_COLOR_CLASS);
    return () => root.classList.remove(ADMIN_COLOR_CLASS);
  }, [on]);
  return null;
}
