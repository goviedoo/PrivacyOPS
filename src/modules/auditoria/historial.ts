import type { Prisma, PrismaClient } from "@prisma/client";
import { escaparLike } from "../../lib/query";
import { ENTIDAD_POR_MODULO } from "../usuarios/matriz";
import { CODIGOS_POR_MODULO } from "./etiquetas";

// Historial de cambios de un RAT (ficha): sus filas de auditoría, la más reciente primero. Solo lectura.
export type EntradaHistorial = {
  auditoria_id: string;
  fecha_hora: string;
  usuario_id: string;
  usuario_nombre: string | null;
  accion: string;
  resultado: string;
  valor_anterior: string | null;
  valor_nuevo: string | null;
};

export const LIMITE_HISTORIAL = 100;

const ENTIDAD_RAT = ENTIDAD_POR_MODULO.rat;

// Filas antiguas (sin entidad_id): la auditoría es append-only y no se pueden completar, así que se reconocen por la
// acción. El ID debe ir seguido de espacio, ":" o fin de texto: RAT-004 no debe traer las de RAT-0040.
function accionesAntiguas(id: string): Prisma.auditoriaWhereInput[] {
  // Códigos con que el RAT escribía la acción antes de guardar entidad / entidad_id ("EDITAR RAT-004: proceso").
  return CODIGOS_POR_MODULO.rat.flatMap((codigo) => {
    const base = `${codigo} ${id}`;
    return [{ accion: base }, { accion: { startsWith: escaparLike(`${base} `) } }, { accion: { startsWith: escaparLike(`${base}:`) } }];
  });
}

const SELECCION = {
  auditoria_id: true,
  fecha_hora: true,
  usuario_id: true,
  accion: true,
  resultado: true,
  valor_anterior: true,
  valor_nuevo: true,
  usuario_administrador: { select: { nombre: true } },
} satisfies Prisma.auditoriaSelect;

// Más reciente primero; a igual fecha, el ID mayor primero (el mismo orden que ORDEN en SQL).
const cmp = (x: string, y: string) => (x < y ? -1 : x > y ? 1 : 0);
const masReciente = (x: { fecha_hora: Date; auditoria_id: string }, y: { fecha_hora: Date; auditoria_id: string }) =>
  y.fecha_hora.getTime() - x.fecha_hora.getTime() || cmp(y.auditoria_id, x.auditoria_id);

const ORDEN: Prisma.auditoriaOrderByWithRelationInput[] = [{ fecha_hora: "desc" }, { auditoria_id: "desc" }];

// Dos consultas en vez de un OR, para que cada una use idx_auditoria_entidad (entidad, entidad_id, fecha_hora):
// - nuevas: igualdad en entidad y entidad_id, ya ordenadas por fecha en el índice;
// - antiguas: entidad_id NULL (entidad NULL o "rat") y la acción por prefijo, que se filtra fila a fila. Su costo
//   crece con las filas antiguas sin entidad_id, que ya no aumentan (todo lo nuevo se escribe con entidad_id).
// Cada una trae como máximo `limite` filas; se mezclan por fecha y se recorta al mismo límite.
export async function historialRat(db: PrismaClient, tratamientoId: string, { limite = LIMITE_HISTORIAL } = {}) {
  // Igual que obtenerRat: el ID tal cual llega en la URL.
  if (!tratamientoId) return [];
  const take = Math.min(LIMITE_HISTORIAL, Math.max(1, Math.floor(limite)));
  const [nuevas, antiguas] = await Promise.all([
    db.auditoria.findMany({ where: { entidad: ENTIDAD_RAT, entidad_id: tratamientoId }, orderBy: ORDEN, take, select: SELECCION }),
    db.auditoria.findMany({
      // Nunca filas de otra entidad: algunas antiguas ya traían entidad "rat" sin entidad_id.
      where: { entidad_id: null, OR: [{ entidad: null }, { entidad: ENTIDAD_RAT }], AND: [{ OR: accionesAntiguas(tratamientoId) }] },
      orderBy: ORDEN,
      take,
      select: SELECCION,
    }),
  ]);
  const filas = [...nuevas, ...antiguas].sort(masReciente).slice(0, take);
  return filas.map((a): EntradaHistorial => ({
    auditoria_id: a.auditoria_id,
    fecha_hora: a.fecha_hora.toISOString(),
    usuario_id: a.usuario_id,
    usuario_nombre: a.usuario_administrador?.nombre || null,
    accion: a.accion,
    resultado: a.resultado,
    valor_anterior: a.valor_anterior,
    valor_nuevo: a.valor_nuevo,
  }));
}
