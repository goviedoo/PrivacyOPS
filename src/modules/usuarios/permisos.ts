// HU-05: helpers de servidor sobre la matriz (matriz.ts). Registran el DENEGADO en auditoría (HU-05 criterio 4).
import { json } from "../../lib/api";
import { registrar } from "../../lib/auditoria";
import { conSesion, type Sesion } from "../../lib/auth";
import { entidadDeModulo, puede, type Accion, type Modulo } from "./matriz";

export * from "./matriz";

// Registra el intento denegado. Devuelve true si la acción fue denegada.
async function denegarSiNoPuede(sesion: Sesion, modulo: Modulo, accion: Accion): Promise<boolean> {
  if (puede(sesion.rol, modulo, accion)) return false;
  await registrar({
    usuarioId: sesion.usuarioId,
    accion: `ACCESO_DENEGADO ${accion}`,
    entidad: entidadDeModulo(modulo),
    resultado: "DENEGADO",
  });
  return true;
}

// Route handlers (uso dentro de conSesion): null si puede; 403 y DENEGADO en auditoría si no.
export async function exigir(sesion: Sesion, modulo: Modulo, accion: Accion): Promise<Response | null> {
  if (!(await denegarSiNoPuede(sesion, modulo, accion))) return null;
  return json({ error: "Sin permiso para esta acción" }, 403);
}

// Route handler con sesión y permiso: 401 sin sesión (conSesion), 403 sin permiso (exigir), si no, el handler.
export function conPermiso<C>(modulo: Modulo, accion: Accion, h: (req: Request, sesion: Sesion, ctx: C) => Promise<Response>) {
  return conSesion<C>(async (req, sesion, ctx) => (await exigir(sesion, modulo, accion)) ?? h(req, sesion, ctx));
}

// Server components: true si la página no debe mostrarse (sin sesión o sin permiso). Audita la denegación.
export async function paginaDenegada(sesion: Sesion | null, modulo: Modulo, accion: Accion): Promise<boolean> {
  if (!sesion) return true;
  return denegarSiNoPuede(sesion, modulo, accion);
}
