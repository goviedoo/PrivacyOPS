// Fechas en hora de Chile (America/Santiago). Solo funciones puras; sirven a servidor y cliente.
// El cálculo de inicio/fin de día (YYYY-MM-DD) vive en @/lib/fecha (inicioDiaSantiago, finDiaSantiago).
const FECHA_HORA = new Intl.DateTimeFormat("en-GB", {
  timeZone: "America/Santiago",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

const FECHA = new Intl.DateTimeFormat("es-CL", { timeZone: "America/Santiago", day: "numeric", month: "short", year: "numeric" });

// Día de calendario de Santiago como YYYY-MM-DD (en-CA da ese formato).
const DIA = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago", year: "numeric", month: "2-digit", day: "2-digit" });

const DIA_MS = 24 * 60 * 60 * 1000;

function aDate(valor: string | Date | null | undefined): Date | null {
  if (!valor) return null;
  const d = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(d.getTime()) ? null : d;
}

// 22/10/2026 · 09:14. Null o inválida → guion.
export function fechaHora(valor: string | Date | null | undefined): string {
  const d = aDate(valor);
  return d ? FECHA_HORA.format(d).replace(", ", " · ") : "—";
}

// 22 oct 2026. Null o inválida → "Sin fecha".
export function fechaCorta(valor: string | Date | null | undefined): string {
  const d = aDate(valor);
  return d ? FECHA.format(d) : "Sin fecha";
}

// Días de calendario entre dos instantes, contados por día de Santiago (no por 24 h): hasta − desde.
// 0 si caen el mismo día; 1 si el segundo es el día siguiente, etc.
export function diasCalendario(desde: Date, hasta: Date): number {
  const clave = (d: Date) => {
    const [y, m, dd] = DIA.format(d).split("-").map(Number);
    return Date.UTC(y, m - 1, dd);
  };
  return Math.round((clave(hasta) - clave(desde)) / DIA_MS);
}
