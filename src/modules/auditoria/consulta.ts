import type { Prisma, PrismaClient } from "@prisma/client";
import { PAGE_SIZE_MAXIMO, rangoPagina } from "../../lib/paginacion";
import { escaparLike } from "../../lib/query";
import { ENTIDADES_AUDITADAS, entidadDeModulo, ENTIDAD_POR_MODULO, puede } from "../usuarios/matriz";
import { CODIGOS_POR_MODULO } from "./etiquetas";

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
  // Rol de quien consulta: los valores de las filas de cuentas (nombre, correo, teléfono) solo se devuelven si
  // puede consultar "cuentas". Sin rol, se ocultan.
  rol?: string;
};

// Acciones de asignación de responsable ARCO+ (valor_anterior/valor_nuevo = usuario_id del operativo).
const PREFIJOS_RESPONSABLE = ["ASIGNAR_RESPONSABLE ", "QUITAR_RESPONSABLE "] as const;
const esAccionResponsable = (accion: string) => PREFIJOS_RESPONSABLE.some((p) => accion.startsWith(p));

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
  // JSON de campos cambiados (RAT, ARCO+), texto libre (otros módulos) o null. Se leen con leerCambios (cambios.ts).
  valor_anterior: string | null;
  valor_nuevo: string | null;
  // Solo en ASIGNAR/QUITAR_RESPONSABLE: nombre del operativo anterior y del nuevo (el id si ya no existe).
  responsable_anterior: string | null;
  responsable_nuevo: string | null;
};

// DEPRECADO (solo para que la página de auditoría compile hasta que la UI use ENTIDADES_AUDITADAS de
// usuarios/matriz.ts). Eran las entidades antiguas; el filtro de la API ya no las acepta tal cual: usa los módulos.
export const MODULOS_AUDITORIA = ["usuario", "rat", "arco"] as const;
export type ModuloAuditoria = (typeof MODULOS_AUDITORIA)[number];

// Acciones de cuentas que guardan valores (nombre, correo, teléfono, rol), por su código.
const CODIGOS_CUENTAS = new RegExp(`^(${CODIGOS_POR_MODULO.cuentas.join("|")})(\\s|$)`);

export async function listarAuditoria(db: PrismaClient, f: FiltrosAuditoria) {
  const page = Math.max(1, Math.floor(f.page));
  const pageSize = Math.min(PAGE_SIZE_MAXIMO, Math.max(1, Math.floor(f.pageSize)));

  const where: Prisma.auditoriaWhereInput = {};
  if (f.desde || f.hasta) {
    where.fecha_hora = { ...(f.desde && { gte: f.desde }), ...(f.hasta && { lte: f.hasta }) };
  }
  // Un usuario también encuentra las asignaciones/quitados en que fue el operativo (valor_nuevo o valor_anterior).
  if (f.usuario_id) {
    where.OR = [
      { usuario_id: f.usuario_id },
      {
        OR: [{ valor_nuevo: f.usuario_id }, { valor_anterior: f.usuario_id }],
        AND: [{ OR: PREFIJOS_RESPONSABLE.map((p) => ({ accion: { startsWith: escaparLike(p) } })) }],
      },
    ];
  }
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
        valor_anterior: true,
        valor_nuevo: true,
        usuario_administrador: { select: { nombre: true } },
      },
    }),
  ]);

  // Auditor: consulta la auditoría pero no las cuentas (HU-05). Ve que hubo un cambio de cuenta, no sus datos.
  const verCuentas = f.rol !== undefined && puede(f.rol, "cuentas", "consultar");
  // Filas antiguas sin entidad: se reconocen por el código de la acción.
  const ocultar = (a: { entidad: string | null; accion: string }) =>
    !verCuentas && (a.entidad === ENTIDAD_POR_MODULO.cuentas || (a.entidad === null && CODIGOS_CUENTAS.test(a.accion)));
  // Nombres de los operativos de las asignaciones de la página: una sola consulta, sin N+1.
  const idsResponsable = [...new Set(filas.filter((a) => esAccionResponsable(a.accion)).flatMap((a) => [a.valor_anterior, a.valor_nuevo]))].filter(
    (id): id is string => id !== null,
  );
  const nombres = new Map(
    idsResponsable.length
      ? (await db.usuario_administrador.findMany({ where: { usuario_id: { in: idsResponsable } }, select: { usuario_id: true, nombre: true } })).map(
          (u) => [u.usuario_id, u.nombre],
        )
      : [],
  );
  const nombreResponsable = (a: { accion: string }, id: string | null) =>
    esAccionResponsable(a.accion) && id !== null ? (nombres.get(id) ?? id) : null;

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
    valor_anterior: ocultar(a) ? null : a.valor_anterior,
    valor_nuevo: ocultar(a) ? null : a.valor_nuevo,
    responsable_anterior: nombreResponsable(a, a.valor_anterior),
    responsable_nuevo: nombreResponsable(a, a.valor_nuevo),
  }));
  return { items, total, page, pageSize, ...rangoPagina({ total, page, pageSize }) };
}
