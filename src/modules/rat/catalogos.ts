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

// Listas fijas de los selectores (dominios.ts): no dependen de la BD.
export const ENUMS_RAT = {
  baseLicitud: [...BASES],
  estadoActividad: [...ESTADOS_ACTIVIDAD],
  estadoInfoLicitud: [...ESTADO_INFO_LICITUD],
  origenDatos: [...ORIGEN_DATOS],
  medioInformacion: [...MEDIO_INFORMACION],
  siNoPendienteTexto: [...SI_NO_PENDIENTE_TEXTO],
  siNoPendiente: [...SI_NO_PENDIENTE],
  mecanismoTransferencia: [...MECANISMO_TRANSFERENCIA],
};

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
    enums: ENUMS_RAT,
  };
}

export type Catalogos = Awaited<ReturnType<typeof cargarCatalogos>>;

// id → nombre de las filas de un catálogo.
const nombresPor = <K extends string>(filas: readonly (Record<K, string> & { nombre: string })[], id: K): Record<string, string> =>
  Object.fromEntries(filas.map((f) => [f[id], f.nombre]));

type CatalogosConNombre = Pick<Catalogos, "finalidades" | "categoriasTitular" | "categoriasDato">;

// Nombres de los catálogos del RAT por columna de tratamiento: el historial y la auditoría muestran
// "Comercial" en vez de "AREA-3". Sirve a leerCambios (auditoria/cambios.ts). Si la página ya cargó los catálogos
// del formulario (cargarCatalogos, o la promesa en curso), se pasan y solo se leen las áreas y las bases.
export async function nombresCatalogosRat(
  db: PrismaClient,
  catalogos?: CatalogosConNombre | Promise<CatalogosConNombre>,
): Promise<Record<string, Record<string, string>>> {
  const [areas, bases, c] = await Promise.all([
    db.area_propietaria.findMany({ select: { area_prop_id: true, nombre: true } }),
    db.cat_base_licitud.findMany({ select: { cat_base_licitud_id: true, nombre: true } }),
    catalogos ??
      Promise.all([
        db.cat_finalidad.findMany({ select: { cat_finalidad_id: true, nombre: true } }),
        db.cat_categoria_titular.findMany({ select: { cat_categoria_titular_id: true, nombre: true } }),
        db.cat_categoria_dato.findMany({ select: { cat_categoria_dato_id: true, nombre: true } }),
      ]).then(([finalidades, categoriasTitular, categoriasDato]) => ({ finalidades, categoriasTitular, categoriasDato })),
  ]);
  return {
    area_propietaria_id: nombresPor(areas, "area_prop_id"),
    cat_base_licitud_id: nombresPor(bases, "cat_base_licitud_id"),
    cat_finalidad_id: nombresPor(c.finalidades, "cat_finalidad_id"),
    cat_categoria_titular_id: nombresPor(c.categoriasTitular, "cat_categoria_titular_id"),
    categoria_dato_max_id: nombresPor(c.categoriasDato, "cat_categoria_dato_id"),
  };
}
