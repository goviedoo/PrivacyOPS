import { prisma } from "@/lib/prisma";
import { errorDominio, json, leerBodyAcotado } from "@/lib/api";
import { ErrorDominio } from "@/modules/rat/errors";
import { crearSolicitudArco } from "@/modules/arco/service";

// HU-02: formulario público del titular. No requiere sesión (el titular no es administrador).
export async function POST(req: Request) {
  const lectura = await leerBodyAcotado(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  if (!lectura.body) return json({ error: "JSON inválido" }, 400);
  try {
    return json(await crearSolicitudArco(prisma, lectura.body), 201);
  } catch (e) {
    if (e instanceof ErrorDominio) return errorDominio(e);
    // Sólo nombre y código: el objeto completo puede incluir valores del titular (RUT, correo).
    console.error("[arco] POST /api/v1/arco", e instanceof Error ? { name: e.name, code: (e as { code?: string }).code } : "desconocido");
    return json({ error: "Error interno" }, 500);
  }
}
