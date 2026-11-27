import { esFechaIso } from "../../lib/fecha";
import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "./requeridos";
import { LONGITUD_RAT, type Limite } from "./longitudes";
import { erroresCondicionales, vacio, type ContextoCondicional } from "./condicionales";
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

// Códigos de catálogo: texto. La existencia en catálogo se valida en service.ts (exigirValido).
const CODIGO_CAMPOS = ["cat_finalidad_id", "cat_categoria_titular_id", "categoria_dato_max_id"] as const;

export { vacio };

// Acepta Date o "YYYY-MM-DD"; rechaza fechas inexistentes como 2026-02-30 (validación de calendario en lib/fecha.ts).
export function parseFecha(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (!esFechaIso(v)) return null;
  return new Date(`${v}T00:00:00Z`);
}

// Tipo y longitud según el mapa (longitudes.ts). Vacío (null o solo espacios) no se valida aquí: lo cubre "Obligatorio".
// Longitud en caracteres (code points), como la cuenta MySQL para VARCHAR en utf8mb4.
export function erroresTipoLongitud(datos: Record<string, unknown>, mapa: Record<string, Limite>): Record<string, string> {
  const errores: Record<string, string> = {};
  for (const [campo, limite] of Object.entries(mapa)) {
    const v = datos[campo];
    if (vacio(v)) continue;
    if (limite === "fecha") {
      if (!(v instanceof Date) && (typeof v !== "string" || parseFecha(v) === null)) {
        errores[campo] = typeof v === "string" ? "Fecha no válida" : "Debe ser texto";
      }
      continue;
    }
    if (typeof v !== "string") {
      errores[campo] = "Debe ser texto";
    } else if (typeof limite === "number" && Array.from(v).length > limite) {
      errores[campo] = `Máximo ${limite} caracteres`;
    }
  }
  return errores;
}

// `contexto`: si la categoría de dato más sensible es Sensible o Especial (lo resuelve quien llama; ver condicionales.ts).
// El servidor siempre lo pasa; sin él, esa regla de la EIPD no se activa.
export function validarRat(
  datos: Record<string, unknown>,
  destino: DestinoValidacion,
  contexto: ContextoCondicional = { categoriaSensible: false },
): Record<string, string> {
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
  for (const [campo, e] of Object.entries(erroresTipoLongitud(datos, LONGITUD_RAT))) errores[campo] ??= e;
  // Reglas condicionales (HU-15 c4): desde Borrador, sea cual sea el destino.
  for (const [campo, e] of Object.entries(erroresCondicionales(datos, contexto))) errores[campo] ??= e;
  return errores;
}
