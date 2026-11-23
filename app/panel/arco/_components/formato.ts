// Etiquetas y formatos compartidos por la lista, el encabezado y el flujo de solicitudes ARCO.
// Fuente única de nombres de estado: el flujo y el chip usan este mapa (nombres de la historia v2).

export const ESTADO_ARCO: Record<string, string> = {
  RECIBIDA: "Recibida",
  EN_PROCESO: "En revisión",
  RESPONDIDA: "Respondida",
  CERRADA: "Cerrada",
  RECHAZADA: "Rechazada",
};

// Tono del badge de cada estado: mismo vocabulario de color que los estados del RAT.
export const TONO_ESTADO_ARCO: Record<string, string> = {
  RECIBIDA: "badge badge-info",
  EN_PROCESO: "badge badge-advertencia",
  RESPONDIDA: "badge badge-exito",
  CERRADA: "badge",
  RECHAZADA: "badge badge-peligro",
};

// Días bajo los que el plazo se marca como próximo a vencer (aviso antes de que venza).
const DIAS_AVISO_PLAZO = 5;

// Tono del badge de plazo: vencido en rojo, próximo a vencer en ámbar, holgado en verde, cerrada neutro.
export function tonoPlazo(limite: Date | null, vencido: boolean, ahora: Date, cerrada = false): string {
  if (cerrada || !limite) return "badge";
  if (vencido) return "badge badge-peligro";
  const dias = Math.ceil((limite.getTime() - ahora.getTime()) / DIA_MS);
  return dias <= DIAS_AVISO_PLAZO ? "badge badge-alerta" : "badge badge-exito";
}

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
