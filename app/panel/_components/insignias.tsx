import { ESTADO } from "@/modules/rat/dominios";
import { rolEtiqueta } from "./etiquetas";
import { textoPlazo } from "../arco/_components/formato";

// Badges semánticos compartidos por usuarios, auditoría, RAT, ARCO+ e inicio (fuente única de clases y textos).
export function RolBadge({ rol }: { rol: string }) {
  return <span className="badge badge-info">{rolEtiqueta(rol, { numerado: true })}</span>;
}

export function EstadoCuentaBadge({ activo }: { activo: boolean }) {
  return <span className={activo ? "badge badge-exito" : "badge"}>{activo ? "Activo" : "Inactivo"}</span>;
}

const RESULTADO: Record<string, { texto: string; clase: string }> = {
  EXITO: { texto: "Éxito", clase: "badge badge-exito" },
  FALLIDO: { texto: "Fallido", clase: "badge badge-peligro" },
  DENEGADO: { texto: "Denegado", clase: "badge badge-advertencia" },
};

export function ResultadoBadge({ resultado }: { resultado: string }) {
  const r = RESULTADO[resultado];
  return <span className={r?.clase ?? "badge"}>{r?.texto ?? resultado}</span>;
}

export function CriticidadBadge({ criticidad }: { criticidad: "alta" | "media" }) {
  return criticidad === "alta" ? <span className="badge badge-peligro">Alta</span> : <span className="badge badge-advertencia">Media</span>;
}

// Estado de un RAT (dominio ESTADO de rat/dominios.ts).
const ESTADO_RAT: Record<string, { texto: string; clase: string }> = {
  [ESTADO.BORRADOR]: { texto: "Borrador", clase: "badge" },
  [ESTADO.EN_REVISION]: { texto: "En revisión", clase: "badge badge-info" },
  [ESTADO.VALIDADO]: { texto: "Validado", clase: "badge badge-exito" },
  [ESTADO.DADO_DE_BAJA]: { texto: "Dado de baja", clase: "badge" },
};

export function EstadoRatBadge({ estado }: { estado: string }) {
  const e = ESTADO_RAT[estado];
  return <span className={e?.clase ?? "badge"}>{e?.texto ?? estado}</span>;
}

// Plazo de una solicitud ARCO+: "Vence en N días", "Vence hoy", "Vencida hace N días" o "Sin plazo activo" si está cerrada.
// porVencer: dentro de la ventana de aviso (HU-14). Va en ámbar con el prefijo "Por vencer" para no depender solo del color.
export function PlazoBadge({ limite, vencido, ahora, cerrada, porVencer = false }: { limite: Date | null; vencido: boolean; ahora: Date; cerrada: boolean; porVencer?: boolean }) {
  if (cerrada) return <span className="badge">{textoPlazo(limite, vencido, ahora, cerrada)}</span>;
  if (vencido) return <span className="badge badge-peligro">{textoPlazo(limite, vencido, ahora, cerrada)}</span>;
  if (porVencer) return <span className="badge badge-advertencia">Por vencer · {textoPlazo(limite, vencido, ahora, cerrada)}</span>;
  return <span className="badge badge-exito">{textoPlazo(limite, vencido, ahora, cerrada)}</span>;
}
