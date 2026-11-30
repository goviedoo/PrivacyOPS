import { errorDominio, json, leerBodyOError } from "../../lib/api";
import { conOrigenValido } from "../../lib/auth";
import { crearLimiteIntentos, ipDe } from "../../lib/limite-intentos";
import { ErrorDominio } from "../rat/errors";

// Endpoints públicos del titular (sin sesión). Un RUT o correo que no coincide cuenta como fallo de la IP;
// tras MAX_FALLOS en la ventana se responde 429 sin consultar la BD. Un límite común para los tres endpoints.
export const MAX_FALLOS = 10;
export const VENTANA_MS = 15 * 60 * 1000;
export const limite = crearLimiteIntentos(MAX_FALLOS, VENTANA_MS);

export function handlerPublico<C>(accion: (body: Record<string, unknown>, ctx: C) => Promise<unknown>) {
  return conOrigenValido<C>(async (req, ctx) => {
    const ip = ipDe(req);
    if (limite.bloqueado(ip)) {
      const res = json({ error: "Demasiados intentos. Inténtalo de nuevo en 15 minutos." }, 429);
      res.headers.set("Retry-After", String(VENTANA_MS / 1000));
      return res;
    }
    const lectura = await leerBodyOError(req);
    if ("respuesta" in lectura) return lectura.respuesta;
    try {
      return json(await accion(lectura.body, ctx));
    } catch (e) {
      if (e instanceof ErrorDominio && e.codigo === "NO_VERIFICADO") limite.fallo(ip);
      if (e instanceof ErrorDominio) return errorDominio(e);
      // Sin el objeto completo: puede incluir el RUT o el correo del titular.
      console.error("[consentimiento]", e instanceof Error ? { name: e.name, code: (e as { code?: string }).code } : "desconocido");
      return json({ error: "Error interno" }, 500);
    }
  });
}
