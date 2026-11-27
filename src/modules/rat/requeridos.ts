// Campos obligatorios por destino (SPEC §4). Sin dependencias de Prisma: lo usan validation.ts y el formulario.
// BORRADOR incluye todas las columnas NOT NULL sin default de tratamiento (db/01-schema.sql):
// sin ellas el INSERT falla, así que se exigen antes de guardar.
export const REQUERIDOS_BORRADOR = [
  "proceso", "actividad_tratamiento", "descripcion", "area_propietaria", "responsable_interno",
  "cat_finalidad_id", "finalidad_especifica", "cat_categoria_titular_id", "categoria_dato_max_id",
  "origen_datos", "mecanismo_obtencion", "operaciones", "sistemas",
  "intervienen_terceros", "transferencia_internacional",
  "plazo_conservacion", "fundamento_plazo_eliminacion", "medidas_seguridad", "evidencia_seguridad",
  "medio_informacion", "canal_derechos",
] as const;
// Columnas NOT NULL de selección (con default en la BD o exigidas en Borrador): un null del cliente se ignora y queda
// el valor guardado (service.ts). Por eso el formulario no ofrece volver a "— elegir —" una vez que tienen valor.
export const COLUMNAS_NO_NULAS = [
  "estado_actividad", "estado_info_licitud", "decisiones_automatizadas", "gran_escala", "usa_ia",
  "intervienen_terceros", "transferencia_internacional",
] as const;
export const REQUERIDOS_EN_REVISION = ["fundamento_licitud"] as const;
export const REQUERIDOS_APROBADO = ["evidencia_licitud", "validado_por_cargo", "fecha_ultima_revision"] as const;
