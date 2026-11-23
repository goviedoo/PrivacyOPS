// Ayudas compartidas por las Server Actions (app/**/actions.ts). No llevan "use server": son utilidades de servidor
// que las acciones importan. Los formularios solo importan el tipo ResultadoAccion.
import { sesionActual, type Sesion } from "./auth";
import { paginaDenegada, type Accion, type Modulo } from "../modules/usuarios/permisos";
import { ErrorDominio } from "../modules/rat/errors";

// Resultado de una acción que NO redirige: errores por campo (validación/conflicto) o un mensaje general.
export type ResultadoAccion = { ok: true } | { ok: false; error?: string; errores?: Record<string, string> };

// Sesión y permiso para una acción. null si no hay sesión o no puede (la denegación queda en auditoría, HU-05).
export async function sesionAutorizada(modulo: Modulo, accion: Accion): Promise<Sesion | null> {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, modulo, accion))) return null;
  return sesion;
}

// Traduce un ErrorDominio a resultado de formulario (mismo contenido que la API REST). Otros errores se relanzan.
export function resultadoDeError(e: unknown): ResultadoAccion {
  if (!(e instanceof ErrorDominio)) throw e;
  return { ok: false, error: e.message, errores: e.errores };
}

export const SIN_PERMISO: ResultadoAccion = { ok: false, error: "No tienes permiso para esta acción o la sesión caducó." };
