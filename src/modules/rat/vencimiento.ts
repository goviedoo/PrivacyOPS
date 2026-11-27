// HU-20: vencimiento derivado del RAT. "Por vencer" y "Vencido" son etiquetas calculadas a partir de las fechas:
// NO son estados, no se guardan en la BD y no cambian el estado del RAT (criterios 4 y 6). Solo funciones puras.
import { enVentanaDeAviso, umbralAlcanzado } from "../../lib/alertas-config";
import { diaSantiagoUtc } from "../../lib/fecha";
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

// Vencimiento del RAT: última revisión + 12 meses (VIGENCIA_MESES). El fin de conservación (Ley 21.719 art. 3 c) no
// entra por decisión (Fase 4): rige para los datos, no para el registro RAT.
export function vencimientoRat({ fechaUltimaRevision }: { fechaUltimaRevision: unknown }, meses = VIGENCIA_MESES): Date | null {
  return vencimientoPorRevision(fechaUltimaRevision, meses);
}

// Días de calendario entre el día `hoyDia` (medianoche UTC) y el vencimiento (DATE, medianoche UTC).
const diasEntre = (vence: Date, hoyDia: number) => Math.round((diaUtc(vence) - hoyDia) / DIA_MS);

// Días de calendario desde hoy hasta el vencimiento: 0 si vence hoy, negativo si ya venció.
// `vence` es un día de calendario (DATE, medianoche UTC); `hoy` es un instante y cuenta su día de Santiago.
export function diasHastaVencimiento(vence: Date, hoy: Date): number {
  return diasEntre(vence, diaSantiagoUtc(hoy).getTime());
}

// Detalle del vencimiento para la UI (HU-20 criterio 2, umbrales escalonados):
// - estado: VENCIDO si el último día ya pasó; POR_VENCER dentro de la ventana de alerta (umbrales de alertas-config);
//   VIGENTE en otro caso; SIN_FECHA sin fecha.
// - dias: días de calendario hasta el vencimiento (null sin fecha).
// - umbral: umbral alcanzado (el menor configurado ≥ días restantes) si está por vencer; null en otro caso.
// - urgente: por vencer en el umbral más estricto (el menor configurado): se muestra con un tono más fuerte.
export type AvisoVencimiento = { estado: EstadoVencimiento; dias: number | null; umbral: number | null; urgente: boolean };

// Calculador de avisos para un mismo "hoy" y umbrales: el día de Santiago y el umbral más estricto se calculan una
// sola vez, no por fila (bandeja, KPIs y conteos recorren todos los RAT).
export function avisadorVencimiento(hoy: Date, umbrales: readonly number[]): (vence: Date | null) => AvisoVencimiento {
  const hoyDia = diaSantiagoUtc(hoy).getTime();
  const masEstricto = Math.min(...umbrales);
  return (vence) => {
    if (!vence) return { estado: "SIN_FECHA", dias: null, umbral: null, urgente: false };
    const dias = diasEntre(vence, hoyDia);
    if (dias < 0) return { estado: "VENCIDO", dias, umbral: null, urgente: false };
    if (!enVentanaDeAviso(dias, umbrales)) return { estado: "VIGENTE", dias, umbral: null, urgente: false };
    const umbral = umbralAlcanzado(dias, umbrales);
    return { estado: "POR_VENCER", dias, umbral, urgente: umbral !== null && umbral === masEstricto };
  };
}

export function avisoVencimiento(vence: Date | null, hoy: Date, umbrales: readonly number[]): AvisoVencimiento {
  return avisadorVencimiento(hoy, umbrales)(vence);
}

// Solo el estado (filtros "por vencer" / "vencidos" y conteos): la misma regla que avisoVencimiento.
export function estadoVencimiento(vence: Date | null, hoy: Date, umbrales: readonly number[]): EstadoVencimiento {
  return avisoVencimiento(vence, hoy, umbrales).estado;
}

// Conteo para indicadores: cuántos están por vencer (y de ellos, cuántos en el umbral más estricto) y cuántos
// vencidos. Sin fecha no cuenta.
export function contarVencimientos(
  vencimientos: readonly (Date | null)[],
  hoy: Date,
  umbrales: readonly number[],
): { por_vencer: number; por_vencer_urgentes: number; vencidos: number } {
  let porVencer = 0;
  let urgentes = 0;
  let vencidos = 0;
  const aviso = avisadorVencimiento(hoy, umbrales);
  for (const v of vencimientos) {
    const { estado, urgente } = aviso(v);
    if (estado === "POR_VENCER") {
      porVencer++;
      if (urgente) urgentes++;
    } else if (estado === "VENCIDO") vencidos++;
  }
  return { por_vencer: porVencer, por_vencer_urgentes: urgentes, vencidos };
}
