/**
 * [CAMINHO]: src/contexts/AdminAccess.ts
 * [MÓDULO]: Diz aos quadros do Admin se quem está olhando pode apagar e alterar, ou só ver e aprovar.
 */
import { createContext, useContext } from "react";

export const AdminAccessContext = createContext(true);
export const useCanManage = () => useContext(AdminAccessContext);
