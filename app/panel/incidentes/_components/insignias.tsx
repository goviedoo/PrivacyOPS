import { ETIQUETA_ESTADO, type EstadoIncidente } from "@/modules/incidentes/estados";

// Severidad (nivel de la última evaluación) y estado del incidente, con los tonos del mockup (pág. 9).
const CLASE_NIVEL: Record<string, string> = {
  Crítico: "badge badge-peligro",
  Alto: "badge badge-alerta",
  Medio: "badge badge-advertencia",
  Bajo: "badge badge-exito",
};

const CLASE_ESTADO: Record<EstadoIncidente, string> = {
  ABIERTO: "badge badge-info",
  EN_EVALUACION: "badge badge-advertencia",
  EN_MITIGACION: "badge badge-info",
  CERRADO: "badge",
};

export function NivelBadge({ nivel }: { nivel: string | null }) {
  return nivel ? <span className={CLASE_NIVEL[nivel] ?? "badge"}>{nivel}</span> : <span className="badge">Sin evaluar</span>;
}

export function EstadoIncidenteBadge({ estado }: { estado: string }) {
  return <span className={CLASE_ESTADO[estado as EstadoIncidente] ?? "badge"}>{ETIQUETA_ESTADO[estado as EstadoIncidente] ?? estado}</span>;
}
