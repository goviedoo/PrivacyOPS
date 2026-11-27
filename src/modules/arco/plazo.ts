import { enVentanaDeAviso, plazoArcoDias } from "../../lib/alertas-config";
import { claveDiaSantiago, diaSantiagoUtc, finDiaSantiago, isoDia } from "../../lib/fecha";
import { correPlazo } from "./estados";

const DIA_MS = 24 * 60 * 60 * 1000;

// Fecha límite de respuesta: creación + plazo configurado (PLAZO_ARCO_DIAS, 30 por defecto), en días corridos.
// Solo se usa al crear: las solicitudes existentes conservan su fecha_hora_limite guardada.
export function calcularFechaLimite(creacion: Date, dias: number = plazoArcoDias()): Date {
  return new Date(creacion.getTime() + dias * DIA_MS);
}

// Vencida si ya pasó el plazo. Una solicitud sin fecha límite (dato incompleto) no se considera vencida.
export function plazoVencido(fechaLimite: Date | null | undefined, ahora: Date): boolean {
  return fechaLimite != null && fechaLimite.getTime() < ahora.getTime();
}

// Regla única para "con plazo vencido": una solicitud RESPONDIDA o CERRADA ya no corre plazo (misma regla que la UI:
// textoPlazo(..., cerrada) y el chip de plazo en lista y detalle).
export function plazoVencidoSolicitud(
  s: { estado_arco_id: string; fecha_hora_limite: Date | null | undefined },
  ahora: Date,
): boolean {
  return correPlazo(s.estado_arco_id) && plazoVencido(s.fecha_hora_limite, ahora);
}

// Días de calendario desde `ahora` hasta `limite`: 0 el mismo día, 1 el día siguiente, negativo si ya pasó el día.
// Se cuentan por día de calendario de Santiago, no por 24 h, igual que el texto del plazo (textoPlazo en
// app/panel/arco/_components/formato.ts).
export function diasRestantes(limite: Date, ahora: Date): number {
  return Math.round((diaSantiagoUtc(limite).getTime() - diaSantiagoUtc(ahora).getTime()) / DIA_MS);
}

// "Por vencer": el plazo sigue corriendo (no vencido) y los días restantes caen dentro de la ventana de aviso
// (umbrales configurados, ver alertas-config.ts). Una solicitud RESPONDIDA o CERRADA no entra aquí: usar plazoPorVencerSolicitud.
export function plazoPorVencer(limite: Date | null | undefined, ahora: Date, umbrales: readonly number[]): boolean {
  if (limite == null || plazoVencido(limite, ahora)) return false;
  return enVentanaDeAviso(diasRestantes(limite, ahora), umbrales);
}

export function plazoPorVencerSolicitud(
  s: { estado_arco_id: string; fecha_hora_limite: Date | null | undefined },
  ahora: Date,
  umbrales: readonly number[],
): boolean {
  return correPlazo(s.estado_arco_id) && plazoPorVencer(s.fecha_hora_limite, ahora, umbrales);
}

// Último instante de la ventana "por vencer" en SQL: fin del día de Santiago que está `max(umbrales)` días después de hoy.
// Equivale a `diasRestantes(limite, ahora) <= max(umbrales)` para límites no vencidos (ver alertas.test.ts).
export function finVentanaPorVencer(ahora: Date, umbrales: readonly number[]): Date {
  const dias = umbrales.length > 0 ? Math.max(...umbrales) : 0;
  const diaLimite = isoDia(new Date(diaSantiagoUtc(ahora).getTime() + dias * DIA_MS));
  const fin = finDiaSantiago(diaLimite);
  if (!fin) throw new Error("No se pudo calcular la ventana de aviso");
  return fin;
}
