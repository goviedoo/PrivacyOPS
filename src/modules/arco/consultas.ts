import type { Prisma, PrismaClient } from "@prisma/client";
import { umbralesArco } from "../../lib/alertas-config";
import { plazoPorVencerSolicitud, plazoVencidoSolicitud } from "./plazo";
import { construirWhereArco, ordenPrisma, repartirPagina, TRAMOS_PLAZO, type FiltrosArco, type ResultadoBusquedaArco } from "./busqueda";

type Db = PrismaClient;

// Campos de la bandeja. Sin datos del titular (minimización): el detalle sí los muestra.
const SELECCION_BANDEJA = {
  solicitud_arco_id: true,
  numero_caso: true,
  soli_tipo: true,
  estado_arco_id: true,
  fecha_hora_creacion: true,
  fecha_hora_limite: true,
  activo: true,
  responsable: { select: { nombre: true } },
} satisfies Prisma.solicitud_arcoSelect;

// Bandeja: búsqueda, filtros, orden y paginación en SQL. Si la página pedida está fuera de rango, se muestra la última.
export async function buscarSolicitudesArco(
  db: Db,
  filtros: FiltrosArco,
  ahora: Date = new Date(),
  umbrales: readonly number[] = umbralesArco(),
): Promise<ResultadoBusquedaArco> {
  const where = construirWhereArco(filtros, ahora, umbrales);
  const total = await db.solicitud_arco.count({ where });
  const paginas = Math.max(1, Math.ceil(total / filtros.pageSize));
  const page = Math.min(filtros.page, paginas);
  const skip = (page - 1) * filtros.pageSize;
  const buscar = (w: Prisma.solicitud_arcoWhereInput, tramo: { skip: number; take: number }) =>
    db.solicitud_arco.findMany({ where: w, orderBy: ordenPrisma(filtros.orden), ...tramo, select: SELECCION_BANDEJA });
  let filas;
  if (filtros.orden === "plazo_asc") {
    const wheres = TRAMOS_PLAZO.map((estados) => ({ AND: [where, { estado_arco_id: { in: [...estados] } }] }));
    const conteos = await Promise.all(wheres.map((w) => db.solicitud_arco.count({ where: w })));
    const tramos = repartirPagina(conteos, skip, filtros.pageSize);
    filas = (await Promise.all(wheres.map((w, i) => (tramos[i].take > 0 ? buscar(w, tramos[i]) : [])))).flat();
  } else {
    filas = await buscar(where, { skip, take: filtros.pageSize });
  }
  const items = filas.map((s) => ({
    ...s,
    plazo_vencido: plazoVencidoSolicitud(s, ahora),
    plazo_por_vencer: plazoPorVencerSolicitud(s, ahora, umbrales),
  }));
  return { items, total, page, pageSize: filtros.pageSize, paginas };
}

// Operativos activos que el DPO puede asignar como responsable de una solicitud.
export async function listarOperativosAsignables(db: Db) {
  return db.usuario_administrador.findMany({
    where: { tipo_rol: "OPERATIVO", activo: true },
    select: { usuario_id: true, nombre: true },
    orderBy: { nombre: "asc" },
  });
}

// Detalle: datos del titular y de la solicitud. Null si no existe.
// paso_revision_hecho: la solicitud pasó alguna vez por EN_PROCESO. El historial no guarda el estado, así que
// se lee de la auditoría, donde cada cambio de estado queda como "ESTADO <id> <de> -> <a>[: motivo]".
export async function obtenerSolicitudArco(db: Db, id: string, ahora: Date = new Date(), umbrales: readonly number[] = umbralesArco()) {
  const s = await db.solicitud_arco.findUnique({
    where: { solicitud_arco_id: id },
    include: {
      titulares: { select: { rut: true, nombre_completo: true, correo_titular: true } },
      responsable: { select: { usuario_id: true, nombre: true } },
    },
  });
  if (!s) return null;
  const cambios = await db.auditoria.findMany({
    where: { accion: { startsWith: `ESTADO ${id} ` } },
    select: { accion: true },
  });
  const paso_revision_hecho = cambios.some((c) => {
    const cabecera = c.accion.split(":")[0];
    return cabecera.endsWith(" -> EN_PROCESO");
  });
  return {
    ...s,
    plazo_vencido: plazoVencidoSolicitud(s, ahora),
    plazo_por_vencer: plazoPorVencerSolicitud(s, ahora, umbrales),
    paso_revision_hecho,
  };
}
