import type { Prisma, PrismaClient } from "@prisma/client";
import { PAGE_SIZE_MAXIMO, rangoPagina } from "../../lib/paginacion";
import { escaparLike } from "../../lib/query";
import { ENTIDADES_AUDITADAS, entidadDeModulo } from "../usuarios/matriz";

export { PAGE_SIZE_DEFECTO, PAGE_SIZE_MAXIMO } from "../../lib/paginacion";

// HU-34: consulta paginada del registro de auditoría. Solo lectura; los filtros son igualdades o prefijos parametrizados.
export type FiltrosAuditoria = {
  desde?: Date;
  hasta?: Date;
  usuario_id?: string;
  // Valor de MODULOS (ENTIDADES_AUDITADAS): "cuentas" se consulta como entidad "usuario" (entidadDeModulo).
  modulo?: string;
  accion?: string;
  page: number;
  pageSize: number;
  // Orden por fecha/hora. Por defecto, el más reciente primero.
  orden?: "asc" | "desc";
};

export type EntradaAuditoriaVista = {
  auditoria_id: string;
  fecha_hora: string;
  usuario_id: string;
  usuario_nombre: string | null;
  accion: string;
  entidad: string | null;
  entidad_id: string | null;
  resultado: string;
  origen: string;
};

// DEPRECADO (solo para que la página de auditoría compile hasta que la UI use ENTIDADES_AUDITADAS de
// usuarios/matriz.ts). Eran las entidades antiguas; el filtro de la API ya no las acepta tal cual: usa los módulos.
export const MODULOS_AUDITORIA = ["usuario", "rat", "arco"] as const;
export type ModuloAuditoria = (typeof MODULOS_AUDITORIA)[number];

export async function listarAuditoria(db: PrismaClient, f: FiltrosAuditoria) {
  const page = Math.max(1, Math.floor(f.page));
  const pageSize = Math.min(PAGE_SIZE_MAXIMO, Math.max(1, Math.floor(f.pageSize)));

  const where: Prisma.auditoriaWhereInput = {};
  if (f.desde || f.hasta) {
    where.fecha_hora = { ...(f.desde && { gte: f.desde }), ...(f.hasta && { lte: f.hasta }) };
  }
  if (f.usuario_id) where.usuario_id = f.usuario_id;
  if (f.modulo) where.entidad = entidadDeModulo(f.modulo);
  // Prefijo literal: el texto del usuario no puede cambiar la búsqueda (comodines de LIKE escapados).
  if (f.accion) where.accion = { startsWith: escaparLike(f.accion) };

  const [total, filas] = await db.$transaction([
    db.auditoria.count({ where }),
    db.auditoria.findMany({
      where,
      orderBy: [{ fecha_hora: f.orden ?? "desc" }, { auditoria_id: f.orden ?? "desc" }],
      skip: (page - 1) * pageSize,
      take: pageSize,
      select: {
        auditoria_id: true,
        fecha_hora: true,
        usuario_id: true,
        accion: true,
        entidad: true,
        entidad_id: true,
        resultado: true,
        origen: true,
        usuario_administrador: { select: { nombre: true } },
      },
    }),
  ]);

  const items: EntradaAuditoriaVista[] = filas.map((a) => ({
    auditoria_id: a.auditoria_id,
    fecha_hora: a.fecha_hora.toISOString(),
    usuario_id: a.usuario_id,
    usuario_nombre: a.usuario_administrador?.nombre ?? null,
    accion: a.accion,
    entidad: a.entidad,
    entidad_id: a.entidad_id,
    resultado: a.resultado,
    origen: a.origen,
  }));
  return { items, total, page, pageSize, ...rangoPagina({ total, page, pageSize }) };
}
