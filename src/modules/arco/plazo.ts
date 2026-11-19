import { PLAZO_RESPUESTA_DIAS } from "./dominios";

const DIA_MS = 24 * 60 * 60 * 1000;

// Fecha límite de respuesta: creación + 30 días corridos (SPEC ARCO: plazo máximo de respuesta).
export function calcularFechaLimite(creacion: Date, dias: number = PLAZO_RESPUESTA_DIAS): Date {
  return new Date(creacion.getTime() + dias * DIA_MS);
}

// Vencida si ya pasó el plazo. Una solicitud sin fecha límite (dato incompleto) no se considera vencida.
export function plazoVencido(fechaLimite: Date | null | undefined, ahora: Date): boolean {
  return fechaLimite != null && fechaLimite.getTime() < ahora.getTime();
}
