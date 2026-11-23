import { randomUUID } from "node:crypto";
import type { Prisma } from "@prisma/client";
import { prisma } from "./prisma";

// HU-34: registro común de operaciones críticas. Append-only: la BD impide UPDATE y DELETE (triggers).
export type ResultadoAuditoria = "EXITO" | "FALLIDO" | "DENEGADO";

export type EntradaAuditoria = {
  usuarioId: string;
  accion: string;
  entidad?: string;
  entidadId?: string;
  resultado?: ResultadoAuditoria; // por defecto EXITO
  origen?: string; // por defecto WEB
  valorAnterior?: string | null; // texto libre; para objetos, JSON.stringify. Sin contraseñas ni tokens.
  valorNuevo?: string | null;
};

// Cliente sobre el que escribir: el global o una transacción (los servicios auditan dentro de tx).
export type ClienteAuditoria = Pick<Prisma.TransactionClient, "auditoria">;

export function registrar(e: EntradaAuditoria, db: ClienteAuditoria = prisma) {
  return db.auditoria.create({
    data: {
      auditoria_id: randomUUID(),
      usuario_id: e.usuarioId,
      accion: e.accion,
      entidad: e.entidad ?? null,
      entidad_id: e.entidadId ?? null,
      resultado: e.resultado ?? "EXITO",
      origen: e.origen ?? "WEB",
      valor_anterior: e.valorAnterior ?? null,
      valor_nuevo: e.valorNuevo ?? null,
    },
  });
}
