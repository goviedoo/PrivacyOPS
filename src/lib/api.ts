import { NextResponse } from "next/server";
import { ErrorDominio } from "../modules/rat/errors";

export const json = (body: unknown, status = 200) => NextResponse.json(body, { status });

// Mapeo SPEC §5: validación y motivo → 422; transición, edición y conflicto → 409; no existe → 404.
export function errorDominio(e: unknown): NextResponse {
  if (!(e instanceof ErrorDominio)) throw e;
  const status =
    e.codigo === "NO_ENCONTRADO" ? 404 : e.codigo === "VALIDACION" || e.codigo === "MOTIVO_REQUERIDO" ? 422 : 409;
  const errors = e.errores ?? (e.codigo === "MOTIVO_REQUERIDO" ? { motivo: e.message } : undefined);
  return json({ error: e.message, ...(errors && { errors }) }, status);
}

// Devuelve null si el body no es un objeto JSON (→ 400 en la ruta).
export async function leerBody(req: Request): Promise<Record<string, unknown> | null> {
  try {
    const b = await req.json();
    return b && typeof b === "object" && !Array.isArray(b) ? (b as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
