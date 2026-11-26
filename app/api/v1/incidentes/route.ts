import { prisma } from "@/lib/prisma";
import { conPermiso } from "@/modules/usuarios/permisos";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { leerFiltrosIncidentes } from "@/modules/incidentes/filtros";
import { crearIncidente, listarIncidentes } from "@/modules/incidentes/service";

// HU-26: listado con búsqueda (q), filtros (estado, severidad, tipo, rat, desde, hasta) y paginación.
export const GET = conPermiso("incidentes", "consultar", async (req) => {
  const { filtros, page, pageSize, errores } = leerFiltrosIncidentes(new URL(req.url).searchParams);
  if (Object.keys(errores).length) return errorValidacion(errores);
  return json(await listarIncidentes(prisma, filtros, { page, pageSize }));
});

// HU-24: registra un incidente (nace Abierto).
export const POST = conPermiso("incidentes", "gestionar", async (req, sesion) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  try {
    return json(await crearIncidente(prisma, lectura.body, sesion.usuarioId), 201);
  } catch (e) {
    return errorDominio(e);
  }
});
