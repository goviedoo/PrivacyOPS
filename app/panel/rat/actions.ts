"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { resultadoDeError, SIN_PERMISO, sesionAutorizada, type ResultadoAccion } from "@/lib/acciones";
import { actualizarRat, crearRat } from "@/modules/rat/service";

// Guardado de RAT (alta y edición). Reglas, validación y auditoría en src/modules/rat/service.ts (sin duplicarlas aquí).
// El formulario es multipaso y solo tiene en el DOM el paso visible: el cuerpo se envía explícitamente desde el estado.

const datosValidos = (datos: unknown): datos is Record<string, unknown> =>
  typeof datos === "object" && datos !== null && !Array.isArray(datos);
const DATOS_NO_VALIDOS: ResultadoAccion = { ok: false, error: "Datos no válidos" };

// Alta: crea el RAT en borrador y redirige a su ficha.
export async function crearRatAccion(datos: Record<string, unknown>): Promise<ResultadoAccion> {
  const sesion = await sesionAutorizada("rat", "gestionar");
  if (!sesion) return SIN_PERMISO;
  if (!datosValidos(datos)) return DATOS_NO_VALIDOS;
  let id: string;
  try {
    const creado = await crearRat(prisma, datos, sesion.usuarioId);
    id = String(creado.tratamiento_id);
  } catch (e) {
    return resultadoDeError(e);
  }
  redirect(`/panel/rat/${id}`);
}

// Edición: guarda sobre la misma ficha. Devuelve ok y revalida la ficha para que muestre los datos nuevos.
export async function actualizarRatAccion(tratamientoId: string, datos: Record<string, unknown>): Promise<ResultadoAccion> {
  const sesion = await sesionAutorizada("rat", "gestionar");
  if (!sesion) return SIN_PERMISO;
  if (!datosValidos(datos)) return DATOS_NO_VALIDOS;
  try {
    await actualizarRat(prisma, tratamientoId, datos, sesion.usuarioId);
  } catch (e) {
    return resultadoDeError(e);
  }
  revalidatePath(`/panel/rat/${tratamientoId}`);
  return { ok: true };
}
