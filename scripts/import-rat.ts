// Carga los RAT reales de la hoja RAT del Excel (RAT_Actualizado_Ley_21719_2026-10-19.xlsx).
// Excluye RAT-001..003 (filas de EJEMPLO según la propia planilla).
// Idempotente: si el ID ya existe, no lo modifica (no pisa ediciones hechas en la app).
// Uso: npx tsx --env-file=.env scripts/import-rat.ts
import { PrismaClient, type Prisma } from "@prisma/client";

type RatSeed = Omit<
  Prisma.RatUncheckedCreateInput,
  "finalidadId" | "categoriaTitularId" | "categoriaDatoMaxId"
> & {
  finalidad: string;
  categoriaTitular: string;
  categoriaDatoMax: string;
};

// Notas de mapeo (ver también Registro_Cambios de la planilla):
// - "Pendiente de informar" en campos opcionales -> null (la planilla lo cuenta como vacío).
// - "Pendiente de informar" en campos obligatorios (proceso) -> se conserva el texto.
// - RAT-004 "Origen de los datos" contenía una referencia de trazabilidad, no un origen: se usa OTRO y queda anotado.
// - RAT-005 no tiene "Estado del registro" en la planilla: queda BORRADOR (default del modelo).
const RATS: RatSeed[] = [
  {
    id: "RAT-004",
    estadoRegistro: "EN_REVISION",
    estadoActividad: "ACTIVA",
    proceso: "Pendiente de informar",
    subproceso: "Pendiente de validar: colocación de tarjetas de crédito (TC), según la descripción",
    actividad: "Enrolamiento TC",
    descripcion: "Enrolamiento de los titulares de datos en la colocación de TC",
    areaPropietaria: "Medios de Pago",
    responsableFila: "Jefe de Medios de Pago",
    finalidad: "Gestión de clientes y contratos",
    finalidadEspecifica: "Pendiente de validar: enrolar a los titulares en el proceso de colocación de TC (según la descripción)",
    baseLicitudConfirmada: "PENDIENTE_INFORMAR",
    fundamentoLicitud: null,
    evidenciaLicitud: null,
    estadoInfoLicitud: "PROPUESTO",
    categoriaTitular: "Clientes",
    categoriaDatoMax: "Económicos y financieros",
    categoriasDatosDetalle: "Nombre, RUT, contacto",
    origenDatos: "OTRO",
    mecanismoObtencion: null,
    operaciones: null,
    sistemas: "Sistema interno; core bancario",
    decisionesAutomatizadas: "NO",
    granEscala: "NO",
    usaIA: "NO",
    intervienenTerceros: "SI",
    encargadosDetalle: "Proveedor Externo Nexus",
    transferenciaInternacional: "NO",
    paisesDestino: null,
    mecanismoTransferencia: "NO_APLICA",
    plazoConservacionConfirmado: null,
    fundamentoPlazo: null,
    medidasSeguridad: "Acceso por rol, respaldo diario",
    evidenciaSeguridad: null,
    medioInformacion: "FORMULARIO",
    referenciaAviso: null,
    canalDerechos: "derechos@empresa.cl",
    referenciaEipd: null,
    fechaUltimaRevision: new Date("2026-10-19T00:00:00Z"),
    validadoPorCargo: null,
    observaciones:
      "Datos informados en la planilla original (RAT_v0 fila 8). Origen de datos no informado (la celda contenía una referencia de trazabilidad): se asignó OTRO, validar. Valores normalizados y propuestas detallados en Registro_Cambios.",
  },
  {
    id: "RAT-005",
    estadoRegistro: "BORRADOR",
    estadoActividad: "ACTIVA",
    proceso: "Pendiente de informar",
    subproceso: null,
    actividad: "Administrar Contratos de Seguros",
    descripcion:
      "se controla vigencia de polizas colectivas y se gestiona con compañía su renovción solo en vigencia, manteniendo todas las caracteristicas de la poliza sin modificaciones",
    areaPropietaria: "G. de Seguros",
    responsableFila: "LUIS COSSIO",
    finalidad: "Gestión de clientes y contratos",
    finalidadEspecifica: "se depositan polizas colectivas en servidor de la gerencia de seguros",
    baseLicitudConfirmada: "CONTRATO_PRECONTRACTUAL",
    fundamentoLicitud: "Contrato",
    evidenciaLicitud: "Poliza de Seguro",
    estadoInfoLicitud: "VALIDADO_CON_EVIDENCIA",
    categoriaTitular: "Clientes",
    categoriaDatoMax: "Datos de salud",
    categoriasDatosDetalle: "Nombre, RUT, contacto, declaracion de Salud.",
    origenDatos: "TITULAR",
    mecanismoObtencion: "Formulario Web",
    operaciones: "Recoleccion, Registro.",
    sistemas: "CRM en la nube",
    decisionesAutomatizadas: "SI",
    granEscala: "SI",
    usaIA: "SI",
    intervienenTerceros: "SI",
    encargadosDetalle: "Compañía de Seguros Cardif",
    transferenciaInternacional: "SI",
    paisesDestino: "Estados Unidos",
    mecanismoTransferencia: "PAIS_NIVEL_ADECUADO",
    plazoConservacionConfirmado: "Teres años desde el Termino del Contrato",
    fundamentoPlazo: "Politica Interna de Plazos de conservación",
    medidasSeguridad: "Registro de Aceso",
    evidenciaSeguridad: "Politica de Seguridad de la Información",
    medioInformacion: "AVISO_WEB",
    referenciaAviso: "https://www.coopeuch.cl/personas/aviso-de-privacidad.html",
    canalDerechos: "oficinaprivacidaddedatos@coopeuch.cl",
    referenciaEipd: "EIDP-2026-03  Aprobada 19/10/2026",
    fechaUltimaRevision: null,
    validadoPorCargo: null,
    observaciones: null,
  },
];

export async function importRat(prisma: PrismaClient) {
  const resultado = { creados: [] as string[], omitidos: [] as string[] };

  for (const { finalidad, categoriaTitular, categoriaDatoMax, ...datos } of RATS) {
    const existe = await prisma.rat.findUnique({ where: { id: datos.id }, select: { id: true } });
    if (existe) {
      resultado.omitidos.push(datos.id);
      continue;
    }

    const [fin, tit, dato] = await Promise.all([
      prisma.catalogoFinalidad.findUniqueOrThrow({ where: { nombre: finalidad } }),
      prisma.catalogoCategoriaTitular.findUniqueOrThrow({ where: { nombre: categoriaTitular } }),
      prisma.catalogoCategoriaDato.findUniqueOrThrow({ where: { nombre: categoriaDatoMax } }),
    ]);

    await prisma.$transaction([
      prisma.rat.create({
        data: { ...datos, finalidadId: fin.id, categoriaTitularId: tit.id, categoriaDatoMaxId: dato.id },
      }),
      prisma.auditLog.create({
        data: {
          usuarioId: null,
          accion: "IMPORT_RAT",
          entidad: "Rat",
          entidadId: datos.id,
          detalle: JSON.stringify({ fuente: "RAT_Actualizado_Ley_21719_2026-10-19.xlsx", hoja: "RAT" }),
          estadoNuevo: datos.estadoRegistro,
        },
      }),
    ]);
    resultado.creados.push(datos.id);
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
