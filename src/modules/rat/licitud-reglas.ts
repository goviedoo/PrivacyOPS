// Reglas de base de licitud (logica-sugerencia-base-licitud.md §3, §5.3 y §8).
// Sin dependencias de Prisma: lo usan el servicio, la siembra y el formulario (cliente).
// Las bases por finalidad NO están aquí: vienen de cat_finalidad_base (db/02-seed.sql).

export const BASES = [
  "CONSENTIMIENTO",
  "OBLIG_ECONOMICAS",
  "OBLIGACION_LEGAL",
  "CONTRATO_PRECONTRACTUAL",
  "INTERES_LEGITIMO",
  "EJERCICIO_DERECHOS",
  "CONSENTIMIENTO_SENSIBLE",
  "EXCEPCION_SENSIBLE",
  "NNA_REPRESENTANTE",
  "OTRA_FUENTE_LEGAL",
  "PENDIENTE_INFORMAR",
  "PENDIENTE_VALIDAR",
] as const;
export type Base = (typeof BASES)[number];

// Etiqueta para el usuario, artículo y si es pendiente (no confirmable). §5.3
export const BASE_INFO: Record<Base, { etiqueta: string; articulo: string; pendiente: boolean }> = {
  CONSENTIMIENTO: { etiqueta: "Consentimiento", articulo: "art. 12", pendiente: false },
  OBLIG_ECONOMICAS: { etiqueta: "Obligaciones económicas, financieras, bancarias o comerciales", articulo: "art. 13 a", pendiente: false },
  OBLIGACION_LEGAL: { etiqueta: "Obligación legal", articulo: "art. 13 b", pendiente: false },
  CONTRATO_PRECONTRACTUAL: { etiqueta: "Contrato o medidas precontractuales", articulo: "art. 13 c", pendiente: false },
  INTERES_LEGITIMO: { etiqueta: "Interés legítimo", articulo: "art. 13 d", pendiente: false },
  EJERCICIO_DERECHOS: { etiqueta: "Formulación, ejercicio o defensa de derechos", articulo: "art. 13 e", pendiente: false },
  CONSENTIMIENTO_SENSIBLE: { etiqueta: "Dato sensible: consentimiento expreso", articulo: "art. 16", pendiente: false },
  EXCEPCION_SENSIBLE: { etiqueta: "Dato sensible: excepción legal", articulo: "art. 16", pendiente: false },
  NNA_REPRESENTANTE: { etiqueta: "NNA: consentimiento de padres o representante", articulo: "art. 16 quáter", pendiente: false },
  OTRA_FUENTE_LEGAL: { etiqueta: "Otra fuente legal", articulo: "—", pendiente: false },
  PENDIENTE_INFORMAR: { etiqueta: "Pendiente de informar", articulo: "—", pendiente: true },
  PENDIENTE_VALIDAR: { etiqueta: "Pendiente de validar", articulo: "—", pendiente: true },
};

// §3.1: tipos de dato que activan la regla 2 (cat_categoria_dato.tipo).
export const TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE: string[] = ["Sensible"];

export type EntradasSugerencia = {
  // bases: en orden, desde cat_finalidad_base (la primera es la sugerencia).
  finalidad: { nombre: string; admiteExcepcionSensible: boolean; bases: Base[] } | null;
  titular: { vulnerable: boolean };
  categoriaDato: { tipo: string };
};

// §3 y §8: la primera regla que aplica define el resultado. Devuelve candidatos ordenados.
export function sugerirBase(e: EntradasSugerencia, tiposSensibles = TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE): Base[] {
  if (!e.finalidad) return []; // regla 0
  if (e.titular.vulnerable) return ["NNA_REPRESENTANTE"]; // regla 1: gana sobre todo
  if (tiposSensibles.includes(e.categoriaDato.tipo) && !e.finalidad.admiteExcepcionSensible) {
    return ["CONSENTIMIENTO_SENSIBLE", "EXCEPCION_SENSIBLE"]; // regla 2: el usuario elige
  }
  return e.finalidad.bases; // regla 3
}

// §1 / §2: cada base confirmada exige una subtabla con la prueba correspondiente (R2).
export type Subtabla =
  | "licitud_consentimiento"
  | "licitud_interes_legitimo"
  | "licitud_contrato"
  | "licitud_fuente_legal"
  | "licitud_excepcion_sensible"
  | "licitud_nna";

export const SUBTABLA_DE_BASE: Record<Base, Subtabla | null> = {
  CONSENTIMIENTO: "licitud_consentimiento",
  CONSENTIMIENTO_SENSIBLE: "licitud_consentimiento",
  INTERES_LEGITIMO: "licitud_interes_legitimo",
  CONTRATO_PRECONTRACTUAL: "licitud_contrato",
  OBLIG_ECONOMICAS: "licitud_fuente_legal",
  OBLIGACION_LEGAL: "licitud_fuente_legal",
  EJERCICIO_DERECHOS: "licitud_fuente_legal",
  OTRA_FUENTE_LEGAL: "licitud_fuente_legal",
  EXCEPCION_SENSIBLE: "licitud_excepcion_sensible",
  NNA_REPRESENTANTE: "licitud_nna",
  PENDIENTE_INFORMAR: null,
  PENDIENTE_VALIDAR: null,
};

// Campos de cada subtabla (nombres de columna) y cuáles son obligatorios (02-modelo-bd.md §2).
export const CAMPOS_SUBTABLA: Record<Subtabla, { requeridos: string[]; opcionales: string[] }> = {
  licitud_consentimiento: { requeridos: ["forma_obtencion", "registro_evidencia_ref"], opcionales: ["fecha_obtencion", "canal_revocacion"] },
  licitud_interes_legitimo: { requeridos: ["interes_invocado", "ponderacion_ref", "resultado_ponderacion"], opcionales: ["mecanismo_oposicion", "fecha_ponderacion"] },
  licitud_contrato: { requeridos: ["contrato_ref"], opcionales: ["es_precontractual"] },
  licitud_fuente_legal: { requeridos: ["norma_ref"], opcionales: [] },
  licitud_excepcion_sensible: { requeridos: ["causal_art16", "norma_ref"], opcionales: [] },
  licitud_nna: { requeridos: ["consentiente", "verificacion_edad_metodo"], opcionales: ["evidencia_ref"] },
};

// Valida solo la subtabla que corresponde a la base. Devuelve errores por campo.
export function validarLicitud(base: Base, datos: Record<string, unknown>): Record<string, string> {
  const sub = SUBTABLA_DE_BASE[base];
  if (!sub) return { cat_base_licitud_id: "Esta base está pendiente y no se puede confirmar" };
  const errores: Record<string, string> = {};
  for (const campo of CAMPOS_SUBTABLA[sub].requeridos) {
    const v = datos[campo];
    if (v == null || (typeof v === "string" && v.trim() === "")) errores[campo] = "Obligatorio";
  }
  return errores;
}
