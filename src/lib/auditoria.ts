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

// Tope de un texto dentro de la auditoría (motivos, justificativos y valores de campos editados).
export const LIMITE_TEXTO_AUDITORIA = 500;
// valor_anterior / valor_nuevo son TEXT (65.535 bytes): por encima de esto no se guardan los valores.
const LIMITE_BYTES_VALOR = 60_000;

// Recorta un texto largo y lo marca con "…" (el original queda en la tabla de negocio).
export function recortarTextoAuditoria(v: string, max = LIMITE_TEXTO_AUDITORIA) {
  return v.length > max ? `${v.slice(0, max)}…` : v;
}

// Valor de auditoría: objeto a JSON; vacío o ausente, null. Si aun así no cabe en TEXT, se guardan solo
// las claves: una auditoría demasiado larga no debe tumbar (rollback) la operación que registra.
export function valorAuditoria(o: Record<string, unknown> | null | undefined): string | null {
  if (!o || !Object.keys(o).length) return null;
  const json = JSON.stringify(o);
  if (Buffer.byteLength(json, "utf8") <= LIMITE_BYTES_VALOR) return json;
  return JSON.stringify(Object.fromEntries(Object.keys(o).map((k) => [k, "(omitido por tamaño)"])));
}
