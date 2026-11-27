import { ESTADO } from "@/modules/rat/dominios";
import { rolEtiqueta } from "./etiquetas";
import { textoPlazo } from "../arco/_components/formato";
import { ETIQUETA_VENCIMIENTO, type AvisoVencimiento } from "@/modules/rat/vencimiento";
import { plural } from "./texto";
import { Icono, type NombreIcono } from "../../_components/iconos";
import type { AccionLegible } from "@/modules/auditoria/etiquetas";

// Badges semánticos compartidos por usuarios, auditoría, RAT, ARCO+ e inicio (fuente única de clases y textos).
export function RolBadge({ rol }: { rol: string }) {
  return <span className="badge badge-info">{rolEtiqueta(rol, { numerado: true })}</span>;
}

export function EstadoCuentaBadge({ activo }: { activo: boolean }) {
  return <span className={activo ? "badge badge-exito" : "badge"}>{activo ? "Activo" : "Inactivo"}</span>;
}

// Resultado de una operación auditada: el éxito es lo normal y va en voz baja; fallos y denegaciones destacan.
export const RESULTADO_LOG: Record<string, { texto: string; clase: string; icono: NombreIcono }> = {
  EXITO: { texto: "Éxito", clase: "resultado-log exito", icono: "check" },
  FALLIDO: { texto: "Fallido", clase: "resultado-log fallido", icono: "alerta" },
  DENEGADO: { texto: "Denegado", clase: "resultado-log denegado", icono: "candado" },
};

export function ResultadoLog({ resultado, icono = true }: { resultado: string; icono?: boolean }) {
  const r = RESULTADO_LOG[resultado] ?? { texto: resultado, clase: "resultado-log", icono: "info" };
  return icono ? <span className={r.clase}><Icono nombre={r.icono} /> {r.texto}</span> : <span className={r.clase}>{r.texto}</span>;
}

// Acción auditada legible (describirAccion): nombre, detalle recortado (completo en el title) y, si se pide, el código.
export function AccionLog({ a, conCodigo = false }: { a: AccionLegible; conCodigo?: boolean }) {
  return (
    <span className="accion-log">
      <strong>{a.nombre}</strong>
      {a.detalle && <span className="accion-detalle" title={a.detalle}>{a.detalle}</span>}
      {conCodigo && <code>{a.codigo}</code>}
    </span>
  );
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

// Nivel de riesgo o severidad (matriz probabilidad × impacto). Mismos tonos en incidentes, riesgos y RAT.
const NIVEL_RIESGO: Record<string, string> = {
  Bajo: "badge badge-exito",
  Medio: "badge badge-advertencia",
  Alto: "badge badge-alerta",
  Crítico: "badge badge-peligro",
};

export function NivelRiesgoBadge({ nivel, vacio = "—" }: { nivel: string | null; vacio?: string }) {
  return nivel ? <span className={NIVEL_RIESGO[nivel] ?? "badge"}>{nivel}</span> : <span className="badge">{vacio}</span>;
}

// Clase de color de cada nivel para barras y puntos (seg-* de globals.css).
export const SEG_NIVEL: Record<string, string> = { Bajo: "seg-exito", Medio: "seg-advertencia", Alto: "seg-alerta", Crítico: "seg-peligro" };

// Acción de mitigación: vencida manda sobre el estado (siempre se muestra en rojo).
export function EstadoAccionBadge({ estado, vencida }: { estado: string; vencida: boolean }) {
  if (vencida) return <span className="badge badge-peligro">Vencida</span>;
  if (estado === "EN_CURSO") return <span className="badge badge-info">En curso</span>;
  if (estado === "COMPLETADO") return <span className="badge badge-exito">Completada</span>;
  return <span className="badge">Pendiente</span>;
}

// Vencimiento derivado de un RAT (HU-20). Nunca es un estado del RAT. Por vencer se escalona por umbral alcanzado
// (criterio 2): el más estricto (urgente, p. ej. ≤ 30 días) en naranja; los más amplios (≤ 60 días) en ámbar.
// La etiqueta usa la misma palabra que el filtro ("Por vencer") más el umbral alcanzado; los días exactos van en la línea
// de detalle (detalleVencimiento), no aquí.
export function VencimientoRatBadge({ aviso }: { aviso: AvisoVencimiento }) {
  const etiqueta = ETIQUETA_VENCIMIENTO[aviso.estado];
  if (aviso.estado === "VENCIDO") return <span className="badge badge-peligro">{etiqueta}</span>;
  if (aviso.estado === "POR_VENCER") {
    // Sin umbral (no debería ocurrir dentro de la ventana) se usan los días restantes.
    const tramo = aviso.umbral !== null ? `≤ ${aviso.umbral} días` : aviso.dias !== null ? plural(aviso.dias, "día") : null;
    return <span className={aviso.urgente ? "badge badge-alerta" : "badge badge-advertencia"}>{tramo ? `${etiqueta} · ${tramo}` : etiqueta}</span>;
  }
  if (aviso.estado === "VIGENTE") return <span className="badge badge-exito">{etiqueta}</span>;
  return <span className="badge">{etiqueta}</span>;
}
