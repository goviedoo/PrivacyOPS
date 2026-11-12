import {
  BaseLicitud,
  EstadoActividad,
  EstadoInfoLicitud,
  MecanismoTransferencia,
  MedioInformacion,
  OrigenDatos,
  SiNoPendiente,
  type PrismaClient,
} from "@prisma/client";

// Usado por GET /api/v1/catalogos y por las páginas del panel.
export async function cargarCatalogos(db: PrismaClient) {
  const [finalidades, categoriasDato, categoriasTitular] = await Promise.all([
    db.catalogoFinalidad.findMany({ orderBy: { id: "asc" }, include: { bases: { orderBy: { orden: "asc" } } } }),
    db.catalogoCategoriaDato.findMany({ orderBy: { id: "asc" } }),
    db.catalogoCategoriaTitular.findMany({ orderBy: { id: "asc" } }),
  ]);
  return {
    // bases ordenadas: el formulario calcula la sugerencia en vivo con el mismo motor que el servidor.
    finalidades: finalidades.map((f) => ({ ...f, bases: f.bases.map((b) => b.base) })),
    categoriasDato,
    categoriasTitular,
    enums: {
      estadoActividad: Object.values(EstadoActividad),
      baseLicitud: Object.values(BaseLicitud),
      estadoInfoLicitud: Object.values(EstadoInfoLicitud),
      origenDatos: Object.values(OrigenDatos),
      medioInformacion: Object.values(MedioInformacion),
      siNoPendiente: Object.values(SiNoPendiente),
      mecanismoTransferencia: Object.values(MecanismoTransferencia),
    },
  };
}

export type Catalogos = Awaited<ReturnType<typeof cargarCatalogos>>;
