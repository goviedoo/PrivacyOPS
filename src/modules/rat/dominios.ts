// Dominios de columnas (CHECK en db/01-schema.sql). Fuente única para validación, formulario y API.
// Son texto con los valores del script: Prisma no genera enums para ellos.

export const ESTADO = {
  BORRADOR: "Borrador",
  EN_REVISION: "En revisión (sin validar)",
  VALIDADO: "Validado",
  DADO_DE_BAJA: "Dado de baja",
} as const;
export type EstadoRegistro = (typeof ESTADO)[keyof typeof ESTADO];
export const ESTADOS_REGISTRO = Object.values(ESTADO) as EstadoRegistro[];

export const ESTADOS_ACTIVIDAD = [
  "Activa", "En diseño (antes de iniciar)", "Suspendida", "Finalizada", "Pendiente de informar",
] as const;

export const ORIGEN_DATOS = [
  "Titular directamente", "Terceros", "Fuente de acceso público", "Generado internamente", "Pendiente de informar",
] as const;

export const MEDIO_INFORMACION = [
  "Aviso de privacidad web", "Cláusula contractual", "Formulario de recolección", "Cartel o aviso físico", "Otro", "Pendiente de informar",
] as const;

// Respuestas "aún no se sabe" (texto del script y códigos del proyecto) y el mecanismo de una transferencia que no existe.
export const PENDIENTE_INFORMAR = "Pendiente de informar";
export const PENDIENTE = "PENDIENTE";
export const NO_APLICA = "NO_APLICA";

// Columnas intervienen_terceros y transferencia_internacional (texto del script).
export const SI_NO_PENDIENTE_TEXTO = ["Sí", "No", "Pendiente de informar"] as const;

export const ESTADO_BASE_LICITUD = ["sugerido", "revisado"] as const;

export const ROL_TERCERO = ["Encargado", "Destinatario", "Corresponsable"] as const;

export const TIPO_CATEGORIA_DATO = ["Personal", "Especial", "Sensible"] as const;

// Columnas extra del proyecto (no están en el script): códigos del modelo anterior.
export const ESTADO_INFO_LICITUD = ["INFORMADO", "NORMALIZADO", "PROPUESTO", "VALIDADO_CON_EVIDENCIA", "PENDIENTE"] as const;
export const SI_NO_PENDIENTE = ["SI", "NO", "PENDIENTE"] as const;
export const MECANISMO_TRANSFERENCIA = [
  "PAIS_NIVEL_ADECUADO", "GARANTIAS_CLAUSULAS", "NORMAS_CORPORATIVAS", "CONSENTIMIENTO_EXCEPCION", "NO_APLICA", "PENDIENTE",
] as const;
