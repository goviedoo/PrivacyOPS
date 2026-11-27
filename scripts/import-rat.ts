// Carga los RAT reales de la hoja RAT del Excel (RAT_Actualizado_Ley_21719_2026-10-19.xlsx).
// Excluye RAT-001..003 (filas de EJEMPLO según la propia planilla).
// Idempotente: si el ID ya existe, no lo modifica (no pisa ediciones hechas en la app).
// Requiere db:schema, db:seed (incluye el administrador USR-ADMIN, dueño de la auditoría).
// Uso: npx tsx --env-file=.env scripts/import-rat.ts
import { createHash, randomUUID } from "node:crypto";
import { PrismaClient } from "@prisma/client";

const ADMIN = "USR-ADMIN";
const PENDIENTE = "Pendiente de informar";

type RatSeed = {
  tratamiento_id: string;
  estado_registro: string;
  estado_actividad: string;
  proceso: string;
  subproceso: string | null;
  actividad_tratamiento: string;
  descripcion: string;
  area_propietaria: string;
  responsable_interno: string;
  finalidad: string; // nombre en cat_finalidad
  finalidad_especifica: string;
  cat_base_licitud_id: string;
  fundamento_licitud: string | null;
  evidencia_licitud: string | null;
  estado_info_licitud: string;
  categoria_titular: string; // nombre en cat_categoria_titular
  categoria_dato_max: string; // nombre en cat_categoria_dato
  categorias_datos_detalle: string | null;
  origen_datos: string;
  mecanismo_obtencion: string;
  operaciones: string;
  sistemas: string;
  decisiones_automatizadas: string;
  gran_escala: string;
  usa_ia: string;
  intervienen_terceros: string;
  encargados_destinatarios: string | null;
  transferencia_internacional: string;
  paises_destino: string | null;
  mecanismo_transferencia: string;
  plazo_conservacion: string;
  fundamento_plazo_eliminacion: string;
  medidas_seguridad: string;
  evidencia_seguridad: string;
  medio_informacion: string;
  referencia_aviso: string | null;
  canal_derechos: string;
  referencia_eipd: string | null;
  fecha_ultima_revision: Date | null;
  validado_por_cargo: string | null;
  observaciones: string | null;
};

// Notas de mapeo (ver también Registro_Cambios de la planilla):
// - "Pendiente de informar" en columnas NOT NULL sin dato en la planilla (el script no admite null).
// - RAT-004 "Origen de los datos" contenía una referencia de trazabilidad, no un origen: el dominio no tiene
//   "OTRO", así que queda "Pendiente de informar" y se anota en observaciones.
// - "Pendiente de informar" en proceso (obligatorio) se conserva como texto.
const RATS: RatSeed[] = [
  {
    tratamiento_id: "RAT-004",
    estado_registro: "En revisión (sin validar)",
    estado_actividad: "Activa",
    proceso: PENDIENTE,
    subproceso: "Pendiente de validar: colocación de tarjetas de crédito (TC), según la descripción",
    actividad_tratamiento: "Enrolamiento TC",
    descripcion: "Enrolamiento de los titulares de datos en la colocación de TC",
    area_propietaria: "Medios de Pago",
    responsable_interno: "Jefe de Medios de Pago",
    finalidad: "Gestión de clientes y contratos",
    finalidad_especifica: "Pendiente de validar: enrolar a los titulares en el proceso de colocación de TC (según la descripción)",
    cat_base_licitud_id: "PENDIENTE_INFORMAR",
    fundamento_licitud: null,
    evidencia_licitud: null,
    estado_info_licitud: "PROPUESTO",
    categoria_titular: "Clientes",
    categoria_dato_max: "Económicos y financieros",
    categorias_datos_detalle: "Nombre, RUT, contacto",
    origen_datos: PENDIENTE,
    mecanismo_obtencion: PENDIENTE,
    operaciones: PENDIENTE,
    sistemas: "Sistema interno; core bancario",
    decisiones_automatizadas: "NO",
    gran_escala: "NO",
    usa_ia: "NO",
    intervienen_terceros: "Sí",
    encargados_destinatarios: "Proveedor Externo Nexus",
    transferencia_internacional: "No",
    paises_destino: null,
    mecanismo_transferencia: "NO_APLICA",
    plazo_conservacion: PENDIENTE,
    fundamento_plazo_eliminacion: PENDIENTE,
    medidas_seguridad: "Acceso por rol, respaldo diario",
    evidencia_seguridad: PENDIENTE,
    medio_informacion: "Formulario de recolección",
    referencia_aviso: null,
    canal_derechos: "derechos@empresa.cl",
    referencia_eipd: null,
    fecha_ultima_revision: new Date("2026-10-19T00:00:00Z"),
    validado_por_cargo: null,
    observaciones:
      "Datos informados en la planilla original (RAT_v0 fila 8). Origen de datos no informado (la celda contenía una referencia de trazabilidad): queda pendiente, validar. Valores normalizados y propuestas detallados en Registro_Cambios.",
  },
  {
    tratamiento_id: "RAT-005",
    estado_registro: "Borrador",
    estado_actividad: "Activa",
    proceso: PENDIENTE,
    subproceso: null,
    actividad_tratamiento: "Administrar Contratos de Seguros",
    descripcion:
      "se controla vigencia de polizas colectivas y se gestiona con compañía su renovción solo en vigencia, manteniendo todas las caracteristicas de la poliza sin modificaciones",
    area_propietaria: "G. de Seguros",
    responsable_interno: "LUIS COSSIO",
    finalidad: "Gestión de clientes y contratos",
    finalidad_especifica: "se depositan polizas colectivas en servidor de la gerencia de seguros",
    cat_base_licitud_id: "CONTRATO_PRECONTRACTUAL",
    fundamento_licitud: "Contrato",
    evidencia_licitud: "Poliza de Seguro",
    estado_info_licitud: "VALIDADO_CON_EVIDENCIA",
    categoria_titular: "Clientes",
    categoria_dato_max: "Datos de salud",
    categorias_datos_detalle: "Nombre, RUT, contacto, declaracion de Salud.",
    origen_datos: "Titular directamente",
    mecanismo_obtencion: "Formulario Web",
    operaciones: "Recoleccion, Registro.",
    sistemas: "CRM en la nube",
    decisiones_automatizadas: "SI",
    gran_escala: "SI",
    usa_ia: "SI",
    intervienen_terceros: "Sí",
    encargados_destinatarios: "Compañía de Seguros Cardif",
    transferencia_internacional: "Sí",
    paises_destino: "Estados Unidos",
    mecanismo_transferencia: "PAIS_NIVEL_ADECUADO",
    plazo_conservacion: "Teres años desde el Termino del Contrato",
    fundamento_plazo_eliminacion: "Politica Interna de Plazos de conservación",
    medidas_seguridad: "Registro de Aceso",
    evidencia_seguridad: "Politica de Seguridad de la Información",
    medio_informacion: "Aviso de privacidad web",
    referencia_aviso: "https://www.coopeuch.cl/personas/aviso-de-privacidad.html",
    canal_derechos: "oficinaprivacidaddedatos@coopeuch.cl",
    referencia_eipd: "EIDP-2026-03  Aprobada 19/10/2026",
    fecha_ultima_revision: null,
    validado_por_cargo: null,
    observaciones: null,
  },
];

// Área propietaria: id estable a partir del nombre (el seed no trae áreas).
function idArea(nombre: string) {
  return `AREA-${createHash("sha1").update(nombre).digest("hex").slice(0, 8)}`;
}

export async function importRat(prisma: PrismaClient) {
  const resultado = { creados: [] as string[], omitidos: [] as string[] };
  const admin = await prisma.usuario_administrador.findUnique({ where: { usuario_id: ADMIN }, select: { usuario_id: true } });
  if (!admin) throw new Error("Falta el administrador USR-ADMIN: corre antes npm run db:seed");

  for (const { finalidad, categoria_titular, categoria_dato_max, area_propietaria, ...datos } of RATS) {
    const existe = await prisma.tratamiento.findUnique({ where: { tratamiento_id: datos.tratamiento_id }, select: { tratamiento_id: true } });
    if (existe) {
      resultado.omitidos.push(datos.tratamiento_id);
      continue;
    }

    const [fin, tit, dato] = await Promise.all([
      prisma.cat_finalidad.findUniqueOrThrow({ where: { nombre: finalidad } }),
      prisma.cat_categoria_titular.findUniqueOrThrow({ where: { nombre: categoria_titular } }),
      prisma.cat_categoria_dato.findUniqueOrThrow({ where: { nombre: categoria_dato_max } }),
    ]);
    const areaId = idArea(area_propietaria);

    await prisma.$transaction([
      prisma.area_propietaria.upsert({
        where: { nombre: area_propietaria },
        create: { area_prop_id: areaId, nombre: area_propietaria },
        update: {},
      }),
      prisma.tratamiento.create({
        data: {
          ...datos,
          area_propietaria_id: areaId,
          cat_finalidad_id: fin.cat_finalidad_id,
          cat_categoria_titular_id: tit.cat_categoria_titular_id,
          categoria_dato_max_id: dato.cat_categoria_dato_id,
        },
      }),
      prisma.auditoria.create({
        data: {
          auditoria_id: randomUUID(),
          usuario_id: ADMIN,
          accion: `IMPORT_RAT ${datos.tratamiento_id} (RAT_Actualizado_Ley_21719_2026-10-19.xlsx, hoja RAT) -> ${datos.estado_registro}`,
          entidad: "rat", // ENTIDAD_POR_MODULO.rat: el filtro por módulo de la auditoría la usa
          entidad_id: datos.tratamiento_id,
        },
      }),
    ]);
    resultado.creados.push(datos.tratamiento_id);
  }

  return resultado;
}

if (require.main === module) {
  const prisma = new PrismaClient();
  importRat(prisma)
    .then((r) => console.log("RAT:", r))
    .catch((e) => {
      console.error(e);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
