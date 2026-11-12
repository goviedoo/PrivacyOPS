import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "./requeridos";
import { parseFecha, vacio } from "./validation";

export type EstadoRevision = "VIGENTE" | "VENCIDA" | "SIN_FECHA";

// Meses de vigencia de una revisión. Antes se leía de la tabla Regla, que el script no tiene.
export const VIGENCIA_MESES = 12;

export function estadoRevision(fecha: unknown, hoy: Date, meses = VIGENCIA_MESES): EstadoRevision {
  const f = parseFecha(fecha);
  if (!f) return "SIN_FECHA";
  const vence = new Date(f);
  // shortcut: setUTCMonth desborda en meses cortos (31 ene + 1 mes = 3 mar), cuando importe usar fin de mes.
  vence.setUTCMonth(vence.getUTCMonth() + meses);
  const hoyDia = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  return hoyDia <= vence.getTime() ? "VIGENTE" : "VENCIDA";
}

// % de campos clave llenados (los mismos que exige VALIDADO).
export function completitud(datos: Record<string, unknown>): number {
  const campos = [...REQUERIDOS_BORRADOR, ...REQUERIDOS_EN_REVISION, ...REQUERIDOS_APROBADO];
  const llenos = campos.filter((c) => !vacio(datos[c])).length;
  return Math.round((llenos * 100) / campos.length);
}
