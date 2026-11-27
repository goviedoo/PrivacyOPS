import { prisma } from "@/lib/prisma";
import { errorValidacion, json, leerBodyOError } from "@/lib/api";
import { conPermiso } from "@/modules/usuarios/permisos";
import { buscarSolicitudesArco } from "@/modules/arco/consultas";
import { aParametrosBusqueda, parsearFiltrosArco, serializarBusqueda, soloAsignadasA } from "@/modules/arco/busqueda";

// HU-09 y HU-35: bandeja ARCO+ con búsqueda por palabra clave (caso, nombre o correo) y filtros.
// Es POST a propósito: el texto buscado puede ser datos personales y no debe quedar en la URL, en el historial
// del navegador, en el Referer ni en los logs de acceso de un GET. Requiere arco · consultar (Operativo y Auditor).
export const POST = conPermiso("arco", "consultar", async (req, sesion) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;

  const { sp, errores: tipos } = aParametrosBusqueda(lectura.body);
  const { valor, errores } = parsearFiltrosArco(sp);
  const todos = { ...tipos, ...errores };
  if (Object.keys(todos).length > 0) return errorValidacion(todos);

  try {
    const ahora = new Date();
    return json(serializarBusqueda(await buscarSolicitudesArco(prisma, { ...valor, responsableId: soloAsignadasA(sesion) }, ahora), ahora));
  } catch (e) {
    // Solo nombre y código: el error completo puede incluir el texto buscado.
    console.error("[arco] POST /api/v1/arco/busqueda", e instanceof Error ? { name: e.name, code: (e as { code?: string }).code } : "desconocido");
    return json({ error: "Error interno" }, 500);
  }
});
