// HU-19 y HU-35: filtrado, ordenamiento y paginación de la bandeja RAT sobre filas ya derivadas. Solo funciones puras.
import { rangoPagina } from "../../lib/paginacion";
import { FILTRO_VENCIMIENTO, NIVEL_SIN_EVALUAR, NIVELES_RIESGO, type FiltrosRat, type NivelRiesgo, type OrdenRat } from "./filtros";
import type { AvisoVencimiento } from "./vencimiento";

export type FilaRat = {
  tratamiento_id: string;
  actividad_tratamiento: string;
  area_propietaria_id: string;
  area: string;
  finalidad: string;
  estado_registro: string;
  nivel_riesgo: NivelRiesgo;
  completitud: number;
  fecha_ultima_revision: Date | null;
  created_at: Date;
  fecha_vencimiento: Date | null;
  aviso_vencimiento: AvisoVencimiento; // días restantes y umbral alcanzado (HU-20 criterio 2)
};

// Texto de la columna nivel_asignado → nivel de la bandeja. Cualquier otro valor cuenta como sin evaluar.
export function nivelRiesgoDe(texto: string | null | undefined): NivelRiesgo {
  return (NIVELES_RIESGO as readonly string[]).includes(texto ?? "") ? (texto as NivelRiesgo) : NIVEL_SIN_EVALUAR;
}

// Búsqueda sin mayúsculas ni tildes: "area" encuentra "Área".
export function normalizarBusqueda(s: string): string {
  return s.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("es");
}

export function filtrarRat(filas: readonly FilaRat[], f: FiltrosRat): FilaRat[] {
  const q = f.q ? normalizarBusqueda(f.q) : "";
  return filas.filter((r) => {
    if (f.estado && r.estado_registro !== f.estado) return false;
    if (f.area && r.area_propietaria_id !== f.area) return false;
    if (f.riesgo && r.nivel_riesgo !== f.riesgo) return false;
    if (f.vencimiento && FILTRO_VENCIMIENTO[f.vencimiento] !== r.aviso_vencimiento.estado) return false;
    if (q && ![r.tratamiento_id, r.actividad_tratamiento, r.finalidad, r.area].some((c) => normalizarBusqueda(c).includes(q))) return false;
    return true;
  });
}

const CLAVE_ORDEN: Record<OrdenRat, (r: FilaRat) => number | string | null> = {
  creado: (r) => r.created_at.getTime(),
  id: (r) => r.tratamiento_id,
  actividad: (r) => r.actividad_tratamiento.toLocaleLowerCase("es"),
  area: (r) => r.area.toLocaleLowerCase("es"),
  estado: (r) => r.estado_registro,
  revision: (r) => r.fecha_ultima_revision?.getTime() ?? null,
  vencimiento: (r) => r.fecha_vencimiento?.getTime() ?? null,
};

// Ordena por la columna elegida y, a igualdad, por ID. Las filas sin valor (sin fecha) van al final en ambos sentidos.
export function ordenarRat(filas: readonly FilaRat[], orden: OrdenRat, dir: "asc" | "desc"): FilaRat[] {
  const clave = CLAVE_ORDEN[orden];
  const signo = dir === "desc" ? -1 : 1;
  const desempate = (a: FilaRat, b: FilaRat) => a.tratamiento_id.localeCompare(b.tratamiento_id);
  return [...filas].sort((a, b) => {
    const ka = clave(a);
    const kb = clave(b);
    if (ka === null || kb === null) return ka === kb ? desempate(a, b) : ka === null ? 1 : -1;
    const c = typeof ka === "number" && typeof kb === "number" ? ka - kb : String(ka).localeCompare(String(kb), "es");
    return c !== 0 ? c * signo : desempate(a, b);
  });
}

// Página de una lista ya filtrada. Si la página pedida está más allá del final, muestra la última.
export function paginarRat<T>(items: readonly T[], page: number, pageSize: number) {
  const total = items.length;
  const paginas = rangoPagina({ total, page, pageSize }).paginas;
  const pagina = Math.min(page, paginas);
  const inicio = (pagina - 1) * pageSize;
  return {
    items: items.slice(inicio, inicio + pageSize),
    total,
    page: pagina,
    pageSize,
    ...rangoPagina({ total, page: pagina, pageSize }),
  };
}
