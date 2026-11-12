import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";

export type EntradaAuditoria = { usuarioId: string; accion: string };

// Append-only: única operación de escritura de auditoría. No hay update ni delete.
// La tabla auditoria del script solo guarda usuario, fecha y acción: los detalles van en el texto de la acción.
export function registrarAuditoria(db: Prisma.TransactionClient, e: EntradaAuditoria) {
  return db.auditoria.create({
    data: { auditoria_id: randomUUID(), usuario_id: e.usuarioId, accion: e.accion },
  });
}
