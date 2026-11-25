import { enVentanaDeAviso, plazoArcoDias } from "../../lib/alertas-config";
import { ZONA_NEGOCIO, finDiaSantiago } from "../../lib/fecha";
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

// Día de calendario de Santiago ("YYYY-MM-DD"). Los días restantes se cuentan por día de calendario, no por 24 h,
// igual que el texto del plazo (textoPlazo en app/panel/arco/_components/formato.ts).
const DIA_SANTIAGO = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_NEGOCIO, year: "numeric", month: "2-digit", day: "2-digit" });

export function diaSantiago(instante: Date): string {
  return DIA_SANTIAGO.format(instante);
}

const aMedianocheUtc = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return Date.UTC(y, m - 1, d);
};

// Días de calendario desde `ahora` hasta `limite`: 0 el mismo día, 1 el día siguiente, negativo si ya pasó el día.
export function diasRestantes(limite: Date, ahora: Date): number {
  return Math.round((aMedianocheUtc(diaSantiago(limite)) - aMedianocheUtc(diaSantiago(ahora))) / DIA_MS);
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
  const [y, m, d] = diaSantiago(ahora).split("-").map(Number);
  const dias = umbrales.length > 0 ? Math.max(...umbrales) : 0;
  const diaLimite = new Date(Date.UTC(y, m - 1, d + dias)).toISOString().slice(0, 10);
  const fin = finDiaSantiago(diaLimite);
  if (!fin) throw new Error("No se pudo calcular la ventana de aviso");
  return fin;
}
