import { prisma } from "@/lib/prisma";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { conPermiso } from "@/modules/usuarios/permisos";
import { actualizarUsuario, obtenerUsuario, type CambiosUsuario } from "@/modules/usuarios/servicio";

type Ctx = { params: Promise<{ id: string }> };

// HU-04: detalle de una cuenta (cuentas · consultar).
export const GET = conPermiso<Ctx>("cuentas", "consultar", async (_req, _sesion, { params }) => {
  const usuario = await obtenerUsuario(prisma, (await params).id);
  if (!usuario) return json({ error: "Usuario no encontrado" }, 404);
  return json(usuario);
});

// HU-04: edición parcial (cuentas · gestionar). Solo se aceptan los campos del contrato; el resto se ignora.
export const PATCH = conPermiso<Ctx>("cuentas", "gestionar", async (req, sesion, { params }) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;

  const errors: Record<string, string> = {};
  const cambios: CambiosUsuario = {};
  const tipoNoValido = "Tipo no válido";

  if ("nombre" in body) {
    if (typeof body.nombre === "string") cambios.nombre = body.nombre;
    else errors.nombre = tipoNoValido;
  }
  if ("correo_electronico" in body) {
    if (typeof body.correo_electronico === "string") cambios.correo_electronico = body.correo_electronico;
    else errors.correo_electronico = tipoNoValido;
  }
  if ("telefono" in body) {
    if (body.telefono === null || typeof body.telefono === "string") cambios.telefono = body.telefono;
    else errors.telefono = tipoNoValido;
  }
  if ("tipo_rol" in body) {
    if (typeof body.tipo_rol === "string") cambios.tipo_rol = body.tipo_rol;
    else errors.tipo_rol = tipoNoValido;
  }
  if ("activo" in body) {
    if (typeof body.activo === "boolean") cambios.activo = body.activo;
    else errors.activo = tipoNoValido;
  }
  if (Object.keys(errors).length) return errorValidacion(errors);

  try {
    return json(await actualizarUsuario(prisma, (await params).id, cambios, sesion));
  } catch (e) {
    return errorDominio(e);
  }
});
