// HU-19 y HU-35: filtros de la bandeja RAT leídos desde la URL. Son datos organizacionales (no personales), así que
// la búsqueda puede ir en la URL. Solo funciones puras: sirven a la página (servidor) y a los tests.
import { leerTexto } from "../../lib/query";
import { ESTADOS_REGISTRO, type EstadoRegistro } from "./dominios";

// Valores de la URL para el filtro de vencimiento → etiqueta derivada de vencimiento.ts. Nunca es un estado.
export const FILTRO_VENCIMIENTO = {
  vigente: "VIGENTE",
  por_vencer: "POR_VENCER",
  vencido: "VENCIDO",
  sin_fecha: "SIN_FECHA",
} as const;
export type ValorVencimiento = keyof typeof FILTRO_VENCIMIENTO;

// Nivel de riesgo: el último nivel asignado en registro_evaluacion_riesgo (Bajo, Medio, Alto, Crítico según db/01-schema.sql).
export const NIVEL_SIN_EVALUAR = "Sin evaluar";
export const NIVELES_RIESGO = ["Bajo", "Medio", "Alto", "Crítico", NIVEL_SIN_EVALUAR] as const;
export type NivelRiesgo = (typeof NIVELES_RIESGO)[number];

export const ORDENES_RAT = ["creado", "id", "actividad", "area", "estado", "revision", "vencimiento"] as const;
export type OrdenRat = (typeof ORDENES_RAT)[number];

export type FiltrosRat = {
  q?: string;
  estado?: EstadoRegistro;
  area?: string; // area_prop_id
  riesgo?: NivelRiesgo;
  vencimiento?: ValorVencimiento;
  orden: OrdenRat;
  dir: "asc" | "desc";
};

export const FILTROS_RAT_DEFECTO: FiltrosRat = { orden: "creado", dir: "asc" };

// Valores desconocidos se ignoran y vuelven al defecto (la URL nunca produce un filtro que no existe).
export function leerFiltrosRat(sp: URLSearchParams): FiltrosRat {
  const estado = ESTADOS_REGISTRO.find((e) => e === sp.get("estado"));
  const riesgo = NIVELES_RIESGO.find((n) => n === sp.get("riesgo"));
  const vencimientoTexto = sp.get("vencimiento") ?? "";
  const vencimiento = Object.hasOwn(FILTRO_VENCIMIENTO, vencimientoTexto) ? (vencimientoTexto as ValorVencimiento) : undefined;
  const orden = ORDENES_RAT.find((o) => o === sp.get("orden")) ?? FILTROS_RAT_DEFECTO.orden;
  return {
    q: leerTexto(sp, "q", 100).valor,
    estado,
    area: leerTexto(sp, "area", 30).valor,
    riesgo,
    vencimiento,
    orden,
    dir: sp.get("dir") === "desc" ? "desc" : "asc",
  };
}

// Query string con solo los valores que difieren del defecto, más los extra (p. ej. page). Para enlaces de la UI.
export function queryRat(f: FiltrosRat, extra: Record<string, string | number | undefined> = {}): string {
  const p = new URLSearchParams();
  if (f.q) p.set("q", f.q);
  if (f.estado) p.set("estado", f.estado);
  if (f.area) p.set("area", f.area);
  if (f.riesgo) p.set("riesgo", f.riesgo);
  if (f.vencimiento) p.set("vencimiento", f.vencimiento);
  if (f.orden !== FILTROS_RAT_DEFECTO.orden) p.set("orden", f.orden);
  if (f.dir !== "asc") p.set("dir", f.dir);
  for (const [clave, valor] of Object.entries(extra)) {
    if (valor !== undefined && valor !== "") p.set(clave, String(valor));
  }
  const texto = p.toString();
  return texto ? `?${texto}` : "";
}
