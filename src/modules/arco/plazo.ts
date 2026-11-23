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

// Regla única para "con plazo vencido": una solicitud CERRADA ya no corre plazo (misma regla que la UI:
// textoPlazo(..., cerrada) y el chip de plazo en lista y detalle).
export function plazoVencidoSolicitud(
  s: { estado_arco_id: string; fecha_hora_limite: Date | null | undefined },
  ahora: Date,
): boolean {
  return s.estado_arco_id !== "CERRADA" && plazoVencido(s.fecha_hora_limite, ahora);
}
