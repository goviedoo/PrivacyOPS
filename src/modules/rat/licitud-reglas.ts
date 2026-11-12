// Reglas de base de licitud (logica-sugerencia-base-licitud.md §3, §4, §5.3 y §8).
// Sin dependencias de Prisma: lo usan el servicio, la siembra y el formulario (cliente).

export const BASES = [
  "CONSENTIMIENTO",
  "OBLIGACIONES_ECONOMICAS",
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
  OBLIGACIONES_ECONOMICAS: { etiqueta: "Obligaciones económicas, financieras, bancarias o comerciales", articulo: "art. 13 a", pendiente: false },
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

// §4: bases en orden por finalidad (clave = nombre de cat_finalidad). La primera es la sugerencia.
export const FINALIDAD_BASES: Record<string, Base[]> = {
  "Gestión de nómina y remuneraciones": ["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"],
  "Reclutamiento y selección": ["CONTRATO_PRECONTRACTUAL"],
  "Gestión de clientes y contratos": ["CONTRATO_PRECONTRACTUAL"],
  "Facturación y cobranza": ["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"],
  "Cumplimiento tributario y contable": ["OBLIGACION_LEGAL"],
  "Prevención de lavado de activos y financiamiento del terrorismo": ["OBLIGACION_LEGAL"],
  "Gestión de proveedores y contratistas": ["CONTRATO_PRECONTRACTUAL"],
  "Atención de reclamos, consultas y soporte": ["CONTRATO_PRECONTRACTUAL"],
  "Marketing directo y publicidad": ["CONSENTIMIENTO"],
  "Envío de newsletter y comunicaciones comerciales": ["CONSENTIMIENTO"],
  "Perfilamiento comercial y segmentación": ["CONSENTIMIENTO"],
  "Cookies y analítica web": ["CONSENTIMIENTO"],
  "Videovigilancia y control de acceso físico": ["INTERES_LEGITIMO"],
  "Registro de visitas": ["INTERES_LEGITIMO"],
  "Seguridad de la información y prevención de fraude": ["INTERES_LEGITIMO"],
  "Encuestas de satisfacción": ["INTERES_LEGITIMO"],
  "Control de asistencia y jornada": ["OBLIGACION_LEGAL"],
  "Salud ocupacional y seguridad laboral": ["OBLIGACION_LEGAL"],
  "Evaluación de desempeño": ["CONTRATO_PRECONTRACTUAL"],
  "Defensa judicial y reclamos": ["EJERCICIO_DERECHOS"],
  "Investigación y análisis estadístico": ["CONSENTIMIENTO"],
  "Otra finalidad (definir)": ["PENDIENTE_INFORMAR"],
};

// §3.1: tipos de dato que activan la regla 2. Por defecto solo SENSIBLE (comportamiento original, H1).
export const TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE: string[] = ["SENSIBLE"];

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
export type Subtabla = "licitudConsentimiento" | "licitudInteresLegitimo" | "licitudContrato" | "licitudFuenteLegal" | "licitudExcepcionSensible" | "licitudNna";

export const SUBTABLA_DE_BASE: Record<Base, Subtabla | null> = {
  CONSENTIMIENTO: "licitudConsentimiento",
  CONSENTIMIENTO_SENSIBLE: "licitudConsentimiento",
  INTERES_LEGITIMO: "licitudInteresLegitimo",
  CONTRATO_PRECONTRACTUAL: "licitudContrato",
  OBLIGACIONES_ECONOMICAS: "licitudFuenteLegal",
  OBLIGACION_LEGAL: "licitudFuenteLegal",
  EJERCICIO_DERECHOS: "licitudFuenteLegal",
  OTRA_FUENTE_LEGAL: "licitudFuenteLegal",
  EXCEPCION_SENSIBLE: "licitudExcepcionSensible",
  NNA_REPRESENTANTE: "licitudNna",
  PENDIENTE_INFORMAR: null,
  PENDIENTE_VALIDAR: null,
};

// Campos de cada subtabla que pide el formulario y cuáles son obligatorios (02-modelo-bd.md §2).
export const CAMPOS_SUBTABLA: Record<Subtabla, { requeridos: string[]; opcionales: string[] }> = {
  licitudConsentimiento: { requeridos: ["formaObtencion", "evidenciaRef"], opcionales: ["fechaObtencion", "canalRevocacion"] },
  licitudInteresLegitimo: { requeridos: ["interesInvocado", "ponderacionRef", "resultadoPonderacion"], opcionales: ["mecanismoOposicion", "fechaPonderacion"] },
  licitudContrato: { requeridos: ["contratoRef"], opcionales: ["esPrecontractual"] },
  licitudFuenteLegal: { requeridos: ["normaRef"], opcionales: [] },
  licitudExcepcionSensible: { requeridos: ["causalArt16", "normaRef"], opcionales: [] },
  licitudNna: { requeridos: ["consentiente", "verificacionEdadMetodo"], opcionales: ["evidenciaRef"] },
};

// Valida solo la subtabla que corresponde a la base. Devuelve errores por campo.
export function validarLicitud(base: Base, datos: Record<string, unknown>): Record<string, string> {
  const sub = SUBTABLA_DE_BASE[base];
  if (!sub) return { baseLicitudConfirmada: "Esta base está pendiente y no se puede confirmar" };
  const errores: Record<string, string> = {};
  for (const campo of CAMPOS_SUBTABLA[sub].requeridos) {
    const v = datos[campo];
    if (v == null || (typeof v === "string" && v.trim() === "")) errores[campo] = "Obligatorio";
  }
  return errores;
}
