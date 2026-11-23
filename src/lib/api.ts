import { NextResponse } from "next/server";
import { ErrorDominio } from "../modules/rat/errors";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

// Mapeo SPEC §5: validación y motivo → 422; transición, edición y conflicto → 409; no existe → 404.
export function errorDominio(e: unknown): NextResponse {
  if (!(e instanceof ErrorDominio)) throw e;
  const status =
    e.codigo === "NO_ENCONTRADO" ? 404 : e.codigo === "VALIDACION" || e.codigo === "MOTIVO_REQUERIDO" || e.codigo === "NO_VERIFICADO" ? 422 : 409;
  const errors = e.errores ?? (e.codigo === "MOTIVO_REQUERIDO" ? { motivo: e.message } : undefined);
  return json({ error: e.message, ...(errors && { errors }) }, status);
}

// 422 con el formato común de validación: { error: "Datos no válidos", errors: { campo: mensaje } }.
export const errorValidacion = (errors: Record<string, string>) => json({ error: "Datos no válidos", errors }, 422);

// 400 cuando el body no es un objeto JSON.
export const respuestaJsonInvalido = () => json({ error: "JSON inválido" }, 400);

// SEC-05: lectura de body con límite de tamaño. Responde 413 si content-length (o el texto leído)
// supera 64 KB. Lo usan todas las rutas que reciben body (arco, login, usuarios, RAT).
export const LIMITE_BODY_BYTES = 64 * 1024;

export type LecturaBody = { body: Record<string, unknown> | null } | { respuesta: NextResponse };

// Body obligatorio como objeto JSON: { body } o { respuesta } (413 si es grande, 400 si no es JSON objeto).
export type LecturaBodyObligatorio = { body: Record<string, unknown> } | { respuesta: NextResponse };

export async function leerBodyOError(req: Request): Promise<LecturaBodyObligatorio> {
  const lectura = await leerBodyAcotado(req);
  if ("respuesta" in lectura) return lectura;
  if (!lectura.body) return { respuesta: respuestaJsonInvalido() };
  return { body: lectura.body };
}

// Devuelve el body como objeto JSON, o { body: null } si no es JSON objeto. Límite 64 KB (413 si se supera).
export async function leerBodyAcotado(req: Request): Promise<LecturaBody> {
  const declarado = Number(req.headers.get("content-length") ?? 0);
  if (declarado > LIMITE_BODY_BYTES) return { respuesta: json({ error: "Cuerpo demasiado grande" }, 413) };
  // Lectura en streaming: se corta al superar el límite (un body chunked no se almacena entero).
  const bytes = await leerHastaLimite(req);
  if (!bytes) return { respuesta: json({ error: "Cuerpo demasiado grande" }, 413) };
  try {
    const b = JSON.parse(new TextDecoder().decode(bytes));
    return { body: b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null };
  } catch {
    return { body: null };
  }
}

// Devuelve los bytes del body o null si supera LIMITE_BODY_BYTES (cancela la lectura al superarlo).
async function leerHastaLimite(req: Request): Promise<Uint8Array | null> {
  if (!req.body) return new Uint8Array();
  const lector = req.body.getReader();
  const trozos: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await lector.read();
    if (done) break;
    total += value.byteLength;
    if (total > LIMITE_BODY_BYTES) {
      await lector.cancel();
      return null;
    }
    trozos.push(value);
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const t of trozos) {
    out.set(t, pos);
    pos += t.byteLength;
  }
  return out;
}
