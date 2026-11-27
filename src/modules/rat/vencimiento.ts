// HU-20: vencimiento derivado del RAT. "Por vencer" y "Vencido" son etiquetas calculadas a partir de las fechas:
// NO son estados, no se guardan en la BD y no cambian el estado del RAT (criterios 4 y 6). Solo funciones puras.
import { enVentanaDeAviso } from "../../lib/alertas-config";
import { diaSantiago } from "../../lib/fecha";
import { vencimientoPorRevision, VIGENCIA_MESES } from "./vigencia";

export type EstadoVencimiento = "VIGENTE" | "POR_VENCER" | "VENCIDO" | "SIN_FECHA";

export const ETIQUETA_VENCIMIENTO: Record<EstadoVencimiento, string> = {
  VIGENTE: "Vigente",
  POR_VENCER: "Por vencer",
  VENCIDO: "Vencido",
  SIN_FECHA: "Sin fecha",
};

const DIA_MS = 24 * 60 * 60 * 1000;

// Día de calendario UTC (medianoche) de una fecha: compara días enteros, no instantes.
function diaUtc(d: Date): number {
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
}

// Vencimiento del RAT: el más próximo entre el de la última revisión (12 meses por defecto) y el del plazo de
// conservación. El modelo guarda plazo_conservacion como TEXTO LIBRE, sin fecha calculable: por eso el llamador hoy
// no pasa fechaFinConservacion y el vencimiento sale solo de la revisión. Si algún día el plazo tiene fecha, basta pasarla.
export function vencimientoRat(
  { fechaUltimaRevision, fechaFinConservacion = null }: { fechaUltimaRevision: unknown; fechaFinConservacion?: Date | null },
  meses = VIGENCIA_MESES,
): Date | null {
  const candidatos: number[] = [];
  const porRevision = vencimientoPorRevision(fechaUltimaRevision, meses);
  if (porRevision) candidatos.push(porRevision.getTime());
  if (fechaFinConservacion && !Number.isNaN(fechaFinConservacion.getTime())) candidatos.push(diaUtc(fechaFinConservacion));
  if (candidatos.length === 0) return null;
  return new Date(Math.min(...candidatos));
}

// Días de calendario desde hoy (día de Santiago) hasta el vencimiento: 0 si vence hoy, negativo si ya venció.
export function diasHastaVencimiento(vence: Date, hoy: Date): number {
  return Math.round((diaUtc(vence) - diaSantiago(hoy).getTime()) / DIA_MS);
}

// VENCIDO si el último día ya pasó; POR_VENCER si quedan días dentro de la ventana de alerta (umbrales de
// alertas-config); VIGENTE en otro caso. Sin fecha → SIN_FECHA.
export function estadoVencimiento(vence: Date | null, hoy: Date, umbrales: readonly number[]): EstadoVencimiento {
  if (!vence) return "SIN_FECHA";
  const dias = diasHastaVencimiento(vence, hoy);
  if (dias < 0) return "VENCIDO";
  return enVentanaDeAviso(dias, umbrales) ? "POR_VENCER" : "VIGENTE";
}

// Conteo para indicadores: cuántos vencimientos están por vencer y cuántos vencidos. Sin fecha no cuenta.
export function contarVencimientos(
  vencimientos: readonly (Date | null)[],
  hoy: Date,
  umbrales: readonly number[],
): { por_vencer: number; vencidos: number } {
  let porVencer = 0;
  let vencidos = 0;
  for (const v of vencimientos) {
    const estado = estadoVencimiento(v, hoy, umbrales);
    if (estado === "POR_VENCER") porVencer++;
    else if (estado === "VENCIDO") vencidos++;
  }
  return { por_vencer: porVencer, vencidos };
}
