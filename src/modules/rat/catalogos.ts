import type { PrismaClient } from "@prisma/client";
import { BASES } from "./licitud-reglas";
import {
  ESTADOS_ACTIVIDAD,
  ESTADO_INFO_LICITUD,
  MECANISMO_TRANSFERENCIA,
  MEDIO_INFORMACION,
  ORIGEN_DATOS,
  SI_NO_PENDIENTE,
  SI_NO_PENDIENTE_TEXTO,
} from "./dominios";

// Usado por GET /api/v1/catalogos y por las páginas del panel.
export async function cargarCatalogos(db: PrismaClient) {
  const [finalidades, categoriasDato, categoriasTitular] = await Promise.all([
    db.cat_finalidad.findMany({
      orderBy: { cat_finalidad_id: "asc" },
      include: { cat_finalidad_base: { orderBy: { orden: "asc" } } },
    }),
    db.cat_categoria_dato.findMany({ orderBy: { cat_categoria_dato_id: "asc" } }),
    db.cat_categoria_titular.findMany({ orderBy: { cat_categoria_titular_id: "asc" } }),
  ]);
  return {
    // bases ordenadas: el formulario calcula la sugerencia en vivo con el mismo motor que el servidor.
    finalidades: finalidades.map(({ cat_finalidad_base, ...f }) => ({
      ...f,
      bases: cat_finalidad_base.map((b) => b.cat_base_licitud_id),
    })),
    categoriasDato,
    categoriasTitular,
    enums: {
      baseLicitud: [...BASES],
      estadoActividad: [...ESTADOS_ACTIVIDAD],
      estadoInfoLicitud: [...ESTADO_INFO_LICITUD],
      origenDatos: [...ORIGEN_DATOS],
      medioInformacion: [...MEDIO_INFORMACION],
      siNoPendienteTexto: [...SI_NO_PENDIENTE_TEXTO],
      siNoPendiente: [...SI_NO_PENDIENTE],
      mecanismoTransferencia: [...MECANISMO_TRANSFERENCIA],
    },
  };
}

export type Catalogos = Awaited<ReturnType<typeof cargarCatalogos>>;
