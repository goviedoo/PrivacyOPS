// Dominios de las solicitudes ARCO (CHECK en db/01-schema.sql y seed de estados en db/02-seed.sql).

export const SOLI_TIPO = [
  "Acceso", "Rectificación", "Supresión", "Oposición", "Portabilidad", "Bloqueo",
] as const;
export type SoliTipo = (typeof SOLI_TIPO)[number];

// Estado con el que nace toda solicitud (estados_solicitud_arco.estado_arco_id).
export const ESTADO_ARCO_INICIAL = "RECIBIDA";

// Plazo máximo de respuesta, en días corridos desde la creación de la solicitud.
export const PLAZO_RESPUESTA_DIAS = 30;

// Una toma sin actividad (toma o cambio de estado) durante este tiempo puede ser tomada por otro administrador.
export const INACTIVIDAD_TOMA_MIN = 30;
