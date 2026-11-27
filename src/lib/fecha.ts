// Fechas de calendario. Solo funciones puras y sin dependencias de servidor: sirven a servidor y cliente.
// La zona de negocio es America/Santiago (Chile): un día "YYYY-MM-DD" es el día en hora de Santiago.

export const ZONA_NEGOCIO = "America/Santiago";

const DIA_MS = 24 * 60 * 60 * 1000;
const FECHA_SOLA = /^(\d{4})-(\d{2})-(\d{2})$/;

const PARTES = new Intl.DateTimeFormat("en-GB", {
  timeZone: ZONA_NEGOCIO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

// true si es texto YYYY-MM-DD que existe en el calendario (ida y vuelta: 2026-02-31 no existe).
export function esFechaIso(s: unknown): s is string {
  if (typeof s !== "string") return false;
  const m = FECHA_SOLA.exec(s);
  if (!m) return false;
  const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
  return isoDia(d) === s;
}

// YYYY-MM-DD de una fecha de calendario guardada como medianoche UTC (columna @db.Date).
export function isoDia(d: Date): string {
  return d.toISOString().slice(0, 10);
}

// Hora de pared de Santiago para un instante, expresada como UTC (para calcular el desfase).
function paredComoUtc(t: number): number {
  const p = Object.fromEntries(PARTES.formatToParts(new Date(t)).map((x) => [x.type, x.value]));
  return Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day), Number(p.hour), Number(p.minute), Number(p.second));
}

// Instante en que en Santiago es la hora de pared `pared` (ms UTC de esa pared). Dos pasos para converger
// con el cambio de horario.
function instanteDePared(pared: number): Date {
  let t = pared;
  for (let i = 0; i < 2; i++) t = pared - (paredComoUtc(t) - t);
  return new Date(t);
}

// Primer instante del día YYYY-MM-DD en Santiago. Null si el texto no es una fecha válida.
export function inicioDiaSantiago(s: string): Date | null {
  if (!esFechaIso(s)) return null;
  const m = FECHA_SOLA.exec(s)!;
  return instanteDePared(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])));
}

// Último milisegundo del día YYYY-MM-DD en Santiago (inclusive: sirve como "hasta" de todo el día).
// Null si el texto no es una fecha válida.
export function finDiaSantiago(s: string): Date | null {
  const inicio = inicioDiaSantiago(s);
  if (!inicio) return null;
  // Inicio del día siguiente menos 1 ms (en vez de sumar 24 h, que falla en los días de cambio de horario).
  const m = FECHA_SOLA.exec(s)!;
  const siguiente = instanteDePared(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) + DIA_MS);
  return new Date(siguiente.getTime() - 1);
}

// ---- "Hoy" como día de calendario ----
// Las columnas DATE (fecha_ultima_revision, fecha_termino...) llegan como medianoche UTC del día de calendario.
// Para compararlas con "hoy" hay que tomar el día de SANTIAGO del instante, no su día UTC: desde las 20:00/21:00
// de Santiago (UTC-4 / UTC-3) el día UTC ya es mañana y un plazo que vence hoy se vería vencido.
const DIA_SANTIAGO = new Intl.DateTimeFormat("en-CA", { timeZone: ZONA_NEGOCIO, year: "numeric", month: "2-digit", day: "2-digit" });

// Día de calendario de Santiago de un instante, como "YYYY-MM-DD".
export function claveDiaSantiago(instante: Date): string {
  return DIA_SANTIAGO.format(instante);
}

// Día de calendario de Santiago de un instante, como medianoche UTC (mismo formato que una columna DATE).
export function diaSantiagoUtc(instante: Date): Date {
  return new Date(`${claveDiaSantiago(instante)}T00:00:00Z`);
}
