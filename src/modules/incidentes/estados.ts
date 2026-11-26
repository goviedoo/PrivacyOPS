// Máquina de estados del incidente (HU-25 criterio 7, HU-27). Módulo puro: sirve a servidor, cliente y tests.
import { ErrorDominio } from "../rat/errors";

export const ESTADOS_INCIDENTE = ["ABIERTO", "EN_EVALUACION", "EN_MITIGACION", "CERRADO"] as const;
export type EstadoIncidente = (typeof ESTADOS_INCIDENTE)[number];

export const ETIQUETA_ESTADO: Record<EstadoIncidente, string> = {
  ABIERTO: "Abierto",
  EN_EVALUACION: "En evaluación",
  EN_MITIGACION: "En mitigación",
  CERRADO: "Cerrado",
};

// Transiciones manuales. EN_EVALUACION → EN_MITIGACION no está: ocurre solo al guardar la evaluación (estadoTrasEvaluar).
// motivo: cierre = resumen de seguimiento; reapertura = justificación.
const TRANSICIONES: Record<EstadoIncidente, { a: EstadoIncidente; motivo: boolean }[]> = {
  ABIERTO: [{ a: "EN_EVALUACION", motivo: false }],
  EN_EVALUACION: [],
  EN_MITIGACION: [{ a: "CERRADO", motivo: true }],
  CERRADO: [{ a: "EN_EVALUACION", motivo: true }],
};

export function siguientesEstados(de: string): EstadoIncidente[] {
  return (TRANSICIONES[de as EstadoIncidente] ?? []).map((t) => t.a);
}

export function transicionar(de: string, a: string, motivo?: string | null) {
  const regla = TRANSICIONES[de as EstadoIncidente]?.find((t) => t.a === a);
  if (!regla) throw new ErrorDominio("TRANSICION_INVALIDA", `No se puede pasar de ${de} a ${a}`);
  const m = motivo?.trim() || null;
  if (regla.motivo && !m) {
    const campo = a === "CERRADO" ? "resumen de seguimiento" : "justificación";
    throw new ErrorDominio("MOTIVO_REQUERIDO", `Pasar a ${ETIQUETA_ESTADO[a as EstadoIncidente]} exige ${campo}`);
  }
  return { de: de as EstadoIncidente, a: a as EstadoIncidente, motivo: m };
}

// Se evalúa estando En evaluación o (nueva evaluación) En mitigación; el incidente queda En mitigación.
export function estadoTrasEvaluar(actual: string): "EN_MITIGACION" {
  if (actual !== "EN_EVALUACION" && actual !== "EN_MITIGACION") {
    throw new ErrorDominio("TRANSICION_INVALIDA", "Solo se evalúa un incidente En evaluación o En mitigación");
  }
  return "EN_MITIGACION";
}
