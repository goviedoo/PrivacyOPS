// Límites de columna tomados del esquema real (prisma/schema.prisma; coincide con db/01-schema.sql).
// Valor: número = VARCHAR(n) (caracteres); null = TEXT (sin límite práctico, solo tipo); "fecha" = DATE.
// Sin este mapa la BD rechaza el dato con error y la API responde 500 en vez de 422.
// Sin dependencias de Prisma: lo usan validation.ts, service.ts y el formulario (cliente).
import type { Subtabla } from "./licitud-reglas";

export type Limite = number | null | "fecha";

// area_propietaria.nombre VARCHAR(120): también se usa al crear el área automáticamente (service.ts).
export const LONGITUD_AREA = 120;

// Campos de tratamiento editables por el usuario. Los códigos de catálogo (cat_*_id, categoria_dato_max_id)
// no están aquí: los valida CODIGO_CAMPOS en validation.ts y la existencia en service.ts (exigirCatalogos).
export const LONGITUD_RAT: Record<string, Limite> = {
  proceso: 120,
  subproceso: 255,
  actividad_tratamiento: 150,
  descripcion: null,
  area_propietaria: LONGITUD_AREA,
  responsable_interno: 120,
  estado_actividad: 40,
  finalidad_especifica: null,
  fundamento_licitud: null,
  evidencia_licitud: 255,
  estado_info_licitud: 30,
  categorias_datos_detalle: null,
  origen_datos: 40,
  mecanismo_obtencion: 255,
  operaciones: null,
  sistemas: 255,
  decisiones_automatizadas: 10,
  gran_escala: 10,
  usa_ia: 10,
  intervienen_terceros: 30,
  encargados_destinatarios: null,
  transferencia_internacional: 30,
  paises_destino: null,
  mecanismo_transferencia: 40,
  plazo_conservacion: 255,
  fundamento_plazo_eliminacion: null,
  medidas_seguridad: null,
  evidencia_seguridad: 255,
  medio_informacion: 60,
  referencia_aviso: 255,
  canal_derechos: 255,
  referencia_eipd: 255,
  validado_por_cargo: 120,
  observaciones: null,
};

// base_revisada_por es VARCHAR(120) en la BD (no 255 como correo_electronico): service.ts lo respeta.
export const LONGITUD_BASE_REVISADA_POR = 120;

// Campos de cada subtabla de licitud (los mismos nombres que CAMPOS_SUBTABLA en licitud-reglas.ts).
export const LONGITUD_SUBTABLA: Record<Subtabla, Record<string, Limite>> = {
  licitud_consentimiento: { forma_obtencion: 255, registro_evidencia_ref: 30, canal_revocacion: 255, fecha_obtencion: "fecha" },
  licitud_interes_legitimo: {
    interes_invocado: null,
    ponderacion_ref: 255,
    resultado_ponderacion: 60,
    mecanismo_oposicion: 255,
    fecha_ponderacion: "fecha",
  },
  licitud_contrato: { contrato_ref: 255 },
  licitud_fuente_legal: { norma_ref: 255 },
  licitud_excepcion_sensible: { causal_art16: 255, norma_ref: 255 },
  licitud_nna: { consentiente: 120, verificacion_edad_metodo: 255, evidencia_ref: 255 },
};
