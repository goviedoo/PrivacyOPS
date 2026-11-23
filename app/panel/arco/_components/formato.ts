// Etiquetas y formatos compartidos por la lista, el encabezado y el flujo de solicitudes ARCO.
// Fuente única de nombres de estado: el flujo y el chip usan este mapa (nombres de la historia v2).

export const ESTADO_ARCO: Record<string, string> = {
  RECIBIDA: "Recibida",
  EN_PROCESO: "En revisión",
  RESPONDIDA: "Respondida",
  CERRADA: "Cerrada",
  RECHAZADA: "Rechazada",
};

const fecha = new Intl.DateTimeFormat("es-CL", { dateStyle: "medium", timeZone: "America/Santiago" });
export const formatoFecha = (d: Date | null) => (d ? fecha.format(d) : "Sin fecha");

const DIA_MS = 24 * 60 * 60 * 1000;

// Texto del plazo: días restantes, o días de atraso si ya venció.
export function textoPlazo(limite: Date | null, vencido: boolean, ahora: Date, cerrada = false): string {
  if (cerrada) return "Sin plazo activo"; // El estado ya dice "Cerrada"; aquí sólo se indica que no corre plazo.
  if (!limite) return "Sin plazo";
  const dias = Math.ceil((limite.getTime() - ahora.getTime()) / DIA_MS);
  if (vencido) return `Vencida hace ${Math.max(1, Math.abs(dias))} ${Math.abs(dias) === 1 ? "día" : "días"}`;
  if (dias === 0) return "Vence hoy";
  return `Vence en ${dias} ${dias === 1 ? "día" : "días"}`;
}

// RUT canónico "12345678-5" → "12.345.678-5" (sólo presentación; la BD guarda el formato canónico).
export function formatoRut(rut: string): string {
  const [cuerpo, dv] = rut.split("-");
  if (!cuerpo || !dv) return rut;
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}
