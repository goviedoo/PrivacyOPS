import { diaSantiago } from "../../lib/fecha";
import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "./requeridos";
import { parseFecha, vacio } from "./validation";

export type EstadoRevision = "VIGENTE" | "VENCIDA" | "SIN_FECHA";

// Meses de vigencia de una revisión. Antes se leía de la tabla Regla, que el script no tiene.
export const VIGENCIA_MESES = 12;

// Suma meses a un día UTC sin desbordar: 31 ene + 1 mes = 28/29 feb (no 3 mar).
export function sumarMeses(f: Date, meses: number): Date {
  const anio = f.getUTCFullYear();
  const mes = f.getUTCMonth() + meses;
  const ultimoDiaDelMes = new Date(Date.UTC(anio, mes + 1, 0)).getUTCDate();
  return new Date(Date.UTC(anio, mes, Math.min(f.getUTCDate(), ultimoDiaDelMes)));
}

// Último día en que la revisión sigue vigente: fecha de última revisión + meses de vigencia. Null sin fecha válida.
export function vencimientoPorRevision(fecha: unknown, meses = VIGENCIA_MESES): Date | null {
  const f = parseFecha(fecha);
  return f ? sumarMeses(f, meses) : null;
}

export function estadoRevision(fecha: unknown, hoy: Date, meses = VIGENCIA_MESES): EstadoRevision {
  const vence = vencimientoPorRevision(fecha, meses);
  if (!vence) return "SIN_FECHA";
  const hoyDia = diaSantiago(hoy).getTime();
  return hoyDia <= vence.getTime() ? "VIGENTE" : "VENCIDA";
}

// % de campos clave llenados (los mismos que exige VALIDADO).
export function completitud(datos: Record<string, unknown>): number {
  const campos = [...REQUERIDOS_BORRADOR, ...REQUERIDOS_EN_REVISION, ...REQUERIDOS_APROBADO];
  const llenos = campos.filter((c) => !vacio(datos[c])).length;
  return Math.round((llenos * 100) / campos.length);
}
