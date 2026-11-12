import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "./requeridos";
import {
  ESTADO,
  ESTADOS_ACTIVIDAD,
  ESTADO_INFO_LICITUD,
  MECANISMO_TRANSFERENCIA,
  MEDIO_INFORMACION,
  ORIGEN_DATOS,
  SI_NO_PENDIENTE,
  SI_NO_PENDIENTE_TEXTO,
  type EstadoRegistro,
} from "./dominios";

export { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION };

export type DestinoValidacion = EstadoRegistro;

const ENUMS: Record<string, readonly string[]> = {
  estado_actividad: ESTADOS_ACTIVIDAD,
  estado_info_licitud: ESTADO_INFO_LICITUD,
  origen_datos: ORIGEN_DATOS,
  medio_informacion: MEDIO_INFORMACION,
  intervienen_terceros: SI_NO_PENDIENTE_TEXTO,
  transferencia_internacional: SI_NO_PENDIENTE_TEXTO,
  decisiones_automatizadas: SI_NO_PENDIENTE,
  gran_escala: SI_NO_PENDIENTE,
  usa_ia: SI_NO_PENDIENTE,
  mecanismo_transferencia: MECANISMO_TRANSFERENCIA,
};

// Códigos de catálogo: texto. La existencia en catálogo se valida en service.ts (exigirCatalogos).
const CODIGO_CAMPOS = ["cat_finalidad_id", "cat_categoria_titular_id", "categoria_dato_max_id"] as const;

export function vacio(v: unknown): boolean {
  return v == null || (typeof v === "string" && v.trim() === "");
}

// Acepta Date o "YYYY-MM-DD"; rechaza fechas inexistentes como 2026-02-30.
export function parseFecha(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}

export function validarRat(datos: Record<string, unknown>, destino: DestinoValidacion): Record<string, string> {
  const requeridos: readonly string[] = [
    ...REQUERIDOS_BORRADOR,
    ...(destino !== ESTADO.BORRADOR ? REQUERIDOS_EN_REVISION : []),
    ...(destino === ESTADO.VALIDADO ? REQUERIDOS_APROBADO : []),
  ];
  const errores: Record<string, string> = {};
  for (const c of requeridos) if (vacio(datos[c])) errores[c] = "Obligatorio";
  for (const [campo, valores] of Object.entries(ENUMS)) {
    const v = datos[campo];
    if (v != null && !valores.includes(v as string)) errores[campo] = "Valor no válido";
  }
  for (const c of CODIGO_CAMPOS) {
    const v = datos[c];
    if (v != null && (typeof v !== "string" || v.length > 10)) errores[c] = "Selecciona una opción válida";
  }
  if (datos.fecha_ultima_revision != null && parseFecha(datos.fecha_ultima_revision) === null) {
    errores.fecha_ultima_revision = "Fecha no válida";
  }
  return errores;
}
