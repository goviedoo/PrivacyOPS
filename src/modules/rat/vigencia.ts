import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION, parseFecha, vacio } from "./validation";

export type EstadoRevision = "VIGENTE" | "VENCIDA" | "SIN_FECHA";

// Fallback sólo si la tabla Regla no tiene `rat.vigencia_meses` (SPEC §2.2 manda leer de Regla).
export const VIGENCIA_MESES_DEFAULT = 12;

export function estadoRevision(fecha: unknown, hoy: Date, meses: number): EstadoRevision {
  const f = parseFecha(fecha);
  if (!f) return "SIN_FECHA";
  const vence = new Date(f);
  // shortcut: setUTCMonth desborda en meses cortos (31 ene + 1 mes = 3 mar), cuando importe usar fin de mes.
  vence.setUTCMonth(vence.getUTCMonth() + meses);
  const hoyDia = Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate());
  return hoyDia <= vence.getTime() ? "VIGENTE" : "VENCIDA";
}

// % de campos clave llenados (los mismos que exige APROBADO).
export function completitud(datos: Record<string, unknown>): number {
  const campos = [...REQUERIDOS_BORRADOR, ...REQUERIDOS_EN_REVISION, ...REQUERIDOS_APROBADO];
  const llenos = campos.filter((c) => !vacio(datos[c])).length;
  return Math.round((llenos * 100) / campos.length);
}
