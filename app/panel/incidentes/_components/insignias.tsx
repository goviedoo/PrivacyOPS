import { ETIQUETA_ESTADO, type EstadoIncidente } from "@/modules/incidentes/estados";
import { NivelRiesgoBadge } from "../../_components/insignias";

// Severidad (nivel de la última evaluación) y estado del incidente, con los tonos del mockup (pág. 9).
const CLASE_ESTADO: Record<EstadoIncidente, string> = {
  ABIERTO: "badge badge-info",
  EN_EVALUACION: "badge badge-advertencia",
  EN_MITIGACION: "badge badge-alerta",
  CERRADO: "badge",
};

export function NivelBadge({ nivel }: { nivel: string | null }) {
  return <NivelRiesgoBadge nivel={nivel} vacio="Sin evaluar" />;
}

export function EstadoIncidenteBadge({ estado }: { estado: string }) {
  return <span className={CLASE_ESTADO[estado as EstadoIncidente] ?? "badge"}>{ETIQUETA_ESTADO[estado as EstadoIncidente] ?? estado}</span>;
}
