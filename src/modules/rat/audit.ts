import type { EstadoRegistro, Prisma } from "@prisma/client";

export type EntradaAuditoria = {
  usuarioId?: number | null;
  accion: string;
  entidad: string;
  entidadId: string;
  detalle?: unknown;
  estadoAnterior?: EstadoRegistro | null;
  estadoNuevo?: EstadoRegistro | null;
};

// Append-only: única operación de escritura de auditoría. No hay update ni delete.
export function registrarAuditoria(db: Prisma.TransactionClient, e: EntradaAuditoria) {
  return db.auditLog.create({
    data: {
      usuarioId: e.usuarioId ?? null,
      accion: e.accion,
      entidad: e.entidad,
      entidadId: e.entidadId,
      detalle: JSON.stringify(e.detalle ?? {}),
      estadoAnterior: e.estadoAnterior ?? null,
      estadoNuevo: e.estadoNuevo ?? null,
    },
  });
}
