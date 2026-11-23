import type { Prisma } from "@prisma/client";
import { registrar } from "../../lib/auditoria";

export type EntradaAuditoria = { usuarioId: string; accion: string };

// Delegado: la auditoría común vive en src/lib/auditoria.ts. Se mantiene la firma para los servicios RAT y ARCO.
export function registrarAuditoria(db: Prisma.TransactionClient, e: EntradaAuditoria) {
  return registrar({ usuarioId: e.usuarioId, accion: e.accion }, db);
}
