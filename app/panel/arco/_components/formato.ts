import { diasCalendario } from "../../_components/fecha";

// Etiquetas y formatos compartidos por la lista, el encabezado y el flujo de solicitudes ARCO.
// Fuente única de nombres de estado: el flujo y el chip usan este mapa (nombres de la historia v2).

export const ESTADO_ARCO: Record<string, string> = {
  RECIBIDA: "Recibida",
  EN_PROCESO: "En revisión",
  RESPONDIDA: "Respondida",
  CERRADA: "Cerrada",
  RECHAZADA: "Rechazada",
};

// Color del estado: en curso (Recibida azul, En revisión ámbar), con decisión (Respondida verde, Rechazada roja), Cerrada neutra.
export const TONO_ESTADO_ARCO: Record<string, string> = {
  RECIBIDA: "badge badge-info",
  EN_PROCESO: "badge badge-advertencia",
  RESPONDIDA: "badge badge-exito",
  RECHAZADA: "badge badge-peligro",
  CERRADA: "badge",
};

// Texto del plazo por días de calendario de Santiago (no por 24 h): "Vence hoy", "Vence en 1 día", "Vencida hace 2 días".
export function textoPlazo(limite: Date | null, vencido: boolean, ahora: Date, cerrada = false): string {
  if (cerrada) return "Sin plazo activo"; // El estado ya dice "Cerrada"; aquí sólo se indica que no corre plazo.
  if (!limite) return "Sin plazo";
  if (vencido) {
    const atraso = diasCalendario(limite, ahora);
    if (atraso <= 0) return "Vencida hoy";
    return `Vencida hace ${atraso} ${atraso === 1 ? "día" : "días"}`;
  }
  const dias = diasCalendario(ahora, limite);
  if (dias <= 0) return "Vence hoy";
  return `Vence en ${dias} ${dias === 1 ? "día" : "días"}`;
}

// RUT canónico "12345678-5" → "12.345.678-5" (sólo presentación; la BD guarda el formato canónico).
export function formatoRut(rut: string): string {
  const [cuerpo, dv] = rut.split("-");
  if (!cuerpo || !dv) return rut;
  return `${cuerpo.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-${dv}`;
}
