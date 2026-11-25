// HU-26: filtros del listado de incidentes leídos desde la URL. Datos de sistema (no personales): pueden ir en la URL.
// Módulo puro: sin Prisma en runtime (solo tipos).
import type { Prisma } from "@prisma/client";
import { finDiaSantiago, inicioDiaSantiago } from "../../lib/fecha";
import { leerPaginacion } from "../../lib/paginacion";
import { leerTexto } from "../../lib/query";
import { NIVELES } from "../riesgos/matriz";
import { ESTADOS_INCIDENTE } from "./estados";

// Valores tal como vienen de la URL (YYYY-MM-DD para fechas): sirven para pintar el formulario y los enlaces.
export type FiltrosIncidentes = { q?: string; estado?: string; severidad?: string; tipo?: string; rat?: string; desde?: string; hasta?: string };
const CLAVES = ["q", "estado", "severidad", "tipo", "rat", "desde", "hasta"] as const;

// Valor fuera de lista o fecha inválida → error por campo (la API responde 422; la página lo descarta).
export function leerFiltrosIncidentes(sp: URLSearchParams) {
  const errores: Record<string, string> = {};
  const f: FiltrosIncidentes = {};
  const largos = { q: 100, tipo: 120, rat: 10, estado: 20, severidad: 10, desde: 10, hasta: 10 };
  for (const clave of CLAVES) {
    const l = leerTexto(sp, clave, largos[clave]);
    if (l.error) errores[clave] = l.error;
    else if (l.valor) f[clave] = l.valor;
  }
  if (f.estado && !(ESTADOS_INCIDENTE as readonly string[]).includes(f.estado)) errores.estado = "Valor no válido";
  if (f.severidad && !(NIVELES as readonly string[]).includes(f.severidad)) errores.severidad = "Valor no válido";
  if (f.desde && !inicioDiaSantiago(f.desde)) errores.desde = "Fecha no válida";
  if (f.hasta && !finDiaSantiago(f.hasta)) errores.hasta = "Fecha no válida";
  for (const clave of Object.keys(errores)) delete f[clave as keyof FiltrosIncidentes];
  const { page, pageSize, errors } = leerPaginacion(sp);
  return { filtros: f, page, pageSize, errores: { ...errores, ...errors } };
}

// Búsqueda por ID, tipo o sistema afectado (case-insensitive en MySQL) y filtros. Un único where para listado y conteo.
export function whereIncidentes(f: FiltrosIncidentes): Prisma.incidente_sysWhereInput {
  const desde = f.desde ? inicioDiaSantiago(f.desde) : null;
  const hasta = f.hasta ? finDiaSantiago(f.hasta) : null;
  return {
    ...(f.q && { OR: [{ incidente_sys_id: { contains: f.q } }, { tipo: { contains: f.q } }, { sistemas_afectados: { contains: f.q } }] }),
    ...(f.estado && { estado: f.estado }),
    ...(f.severidad && { severidad: f.severidad }),
    ...(f.tipo && { tipo: f.tipo }),
    ...(f.rat && { incidente_rat: { some: { tratamiento_id: f.rat } } }),
    ...((desde || hasta) && { fecha_hora: { ...(desde && { gte: desde }), ...(hasta && { lte: hasta }) } }),
  };
}

// Query string con los filtros con valor, más los extra (p. ej. page). Para los enlaces de la UI.
export function queryIncidentes(f: FiltrosIncidentes, extra: Record<string, string | number | undefined> = {}): string {
  const p = new URLSearchParams();
  for (const [clave, valor] of Object.entries({ ...f, ...extra })) if (valor !== undefined && valor !== "") p.set(clave, String(valor));
  const t = p.toString();
  return t ? `?${t}` : "";
}
