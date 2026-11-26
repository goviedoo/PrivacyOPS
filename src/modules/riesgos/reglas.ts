// HU-21 y HU-22: reglas puras de la evaluación de riesgo de un RAT y de su plan de mitigación. Sin dependencias de
// servidor: las usan el servicio, la UI (cálculo en vivo) y el panel de KPIs.
import { esFechaIso } from "../../lib/fecha";
import { diasHastaVencimiento } from "../rat/vencimiento";
import { NIVELES, esNivel, rango, type Nivel } from "./matriz";

export const TIPOS_CONTROL = ["TECNICO", "CONTRACTUAL", "ORGANIZACIONAL"] as const;
export type TipoControl = (typeof TIPOS_CONTROL)[number];
export const ETIQUETA_TIPO_CONTROL: Record<TipoControl, string> = {
  TECNICO: "Técnico",
  CONTRACTUAL: "Contractual",
  ORGANIZACIONAL: "Organizacional",
};

export const ESTADOS_ACCION = ["PENDIENTE", "EN_CURSO", "COMPLETADO"] as const;
export type EstadoAccion = (typeof ESTADOS_ACCION)[number];
export const ETIQUETA_ESTADO_ACCION: Record<EstadoAccion, string> = {
  PENDIENTE: "Pendiente",
  EN_CURSO: "En curso",
  COMPLETADO: "Completado",
};

// Límites de las columnas (db/01-schema.sql): un texto más largo daría 500 en vez de 422.
const MAX_RESPONSABLE = 120;
const MAX_TEXTO = 5000;

// shortcut: regla de residual provisional, reemplazar cuando el cliente defina el cálculo
// Baja un nivel (nunca bajo "Bajo") si los controles cubren al menos 2 tipos distintos; si no, igual al inherente.
export function nivelResidual(inherente: Nivel, tipos: readonly string[]): Nivel {
  return new Set(tipos).size >= 2 ? NIVELES[Math.max(0, rango(inherente) - 1)] : inherente;
}

// Vencida: fecha de término anterior a hoy y no completada. Derivado: nunca cierra la acción (HU-22 criterio 6).
export function accionVencida(a: { fecha_termino: Date; estado: string }, hoy: Date): boolean {
  return a.estado !== "COMPLETADO" && diasHastaVencimiento(a.fecha_termino, hoy) < 0;
}

type Errores = Record<string, string>;
const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

export type EvaluacionValida = {
  probabilidad: Nivel;
  impacto: Nivel;
  controles: { tipo: TipoControl; descripcion: string }[];
  eipd_referencia: string | null;
};

// Probabilidad e impacto en la matriz; al menos un control con tipo y descripción; EIPD opcional.
export function validarEvaluacion(e: Record<string, unknown>): { errores: Errores; datos: EvaluacionValida } {
  const errores: Errores = {};
  if (!esNivel(e.probabilidad)) errores.probabilidad = "Selecciona un nivel";
  if (!esNivel(e.impacto)) errores.impacto = "Selecciona un nivel";
  const lista = Array.isArray(e.controles) ? e.controles : [];
  const controles = lista.map((c) => {
    const o = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
    return { tipo: o.tipo as TipoControl, descripcion: texto(o.descripcion) };
  });
  if (controles.length === 0) errores.controles = "Registra al menos un control";
  else if (controles.some((c) => !(TIPOS_CONTROL as readonly string[]).includes(c.tipo) || !c.descripcion)) {
    errores.controles = "Cada control necesita tipo y descripción";
  } else if (controles.some((c) => c.descripcion.length > MAX_TEXTO)) errores.controles = `Máximo ${MAX_TEXTO} caracteres por control`;
  const eipd = texto(e.eipd_referencia);
  if (eipd.length > MAX_TEXTO) errores.eipd_referencia = `Máximo ${MAX_TEXTO} caracteres`;
  return {
    errores,
    datos: { probabilidad: e.probabilidad as Nivel, impacto: e.impacto as Nivel, controles, eipd_referencia: eipd || null },
  };
}

export type AccionValida = { descripcion: string; responsable: string; fecha_inicio: string; fecha_termino: string };

// Alta de acción: todos los campos obligatorios y término ≥ inicio (fechas YYYY-MM-DD).
export function validarAccion(a: Record<string, unknown>): { errores: Errores; datos: AccionValida } {
  const datos = {
    descripcion: texto(a.descripcion),
    responsable: texto(a.responsable),
    fecha_inicio: texto(a.fecha_inicio),
    fecha_termino: texto(a.fecha_termino),
  };
  const errores: Errores = {};
  if (!datos.descripcion) errores.descripcion = "Obligatorio";
  else if (datos.descripcion.length > MAX_TEXTO) errores.descripcion = `Máximo ${MAX_TEXTO} caracteres`;
  Object.assign(errores, validarResponsable(datos.responsable));
  for (const c of ["fecha_inicio", "fecha_termino"] as const) {
    if (!datos[c]) errores[c] = "Obligatorio";
    else if (!esFechaIso(datos[c])) errores[c] = "Fecha no válida";
  }
  if (!errores.fecha_inicio && !errores.fecha_termino && datos.fecha_termino < datos.fecha_inicio) {
    errores.fecha_termino = "Debe ser igual o posterior a la fecha de inicio";
  }
  return { errores, datos };
}

export function validarResponsable(r: string): Errores {
  if (!r) return { responsable: "Obligatorio" };
  if (r.length > MAX_RESPONSABLE) return { responsable: `Máximo ${MAX_RESPONSABLE} caracteres` };
  return {};
}
