import { prisma } from "@/lib/prisma";
import { errorDominio, errorValidacion, json, leerBodyOError } from "@/lib/api";
import { leerBooleano, leerTexto } from "@/lib/query";
import { conPermiso } from "@/modules/usuarios/permisos";
import { crearUsuario, listarUsuarios, type FiltrosUsuarios } from "@/modules/usuarios/servicio";

const ROLES_FILTRO = ["SUPERADMIN", "DPO", "AUDITOR", "OPERATIVO"] as const;

// HU-04 criterio 1: listado con nombre, correo, rol, estado y último acceso. Solo SUPERADMIN y DPO (cuentas · consultar).
export const GET = conPermiso("cuentas", "consultar", async (req) => {
  const sp = new URL(req.url).searchParams;
  const errors: Record<string, string> = {};

  const q = leerTexto(sp, "q", 120);
  if (q.error) errors.q = q.error;

  const tipoRol = leerTexto(sp, "tipo_rol");
  if (tipoRol.valor !== undefined && !(ROLES_FILTRO as readonly string[]).includes(tipoRol.valor)) errors.tipo_rol = "Valor no válido";

  const activo = leerBooleano(sp, "activo");
  if (activo.error) errors.activo = activo.error;

  if (Object.keys(errors).length) return json({ error: "Filtro no válido", errors }, 422);

  const filtros: FiltrosUsuarios = {
    ...(q.valor && { q: q.valor }),
    ...(tipoRol.valor && { tipo_rol: tipoRol.valor as FiltrosUsuarios["tipo_rol"] }),
    ...(activo.valor !== undefined && { activo: activo.valor }),
  };
  return json({ items: await listarUsuarios(prisma, filtros) });
});

// HU-03: alta de cuenta. Solo gestiona cuentas (SUPERADMIN). El rol y la contraseña se validan en el servicio.
export const POST = conPermiso("cuentas", "gestionar", async (req, sesion) => {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;

  const texto = (v: unknown) => (typeof v === "string" ? v : "");
  const password = texto(body.password);
  const confirmacion = texto(body.password_confirmacion);
  if (password !== confirmacion) return errorValidacion({ password_confirmacion: "No coincide con la contraseña" });

  try {
    const creado = await crearUsuario(
      prisma,
      {
        nombre: texto(body.nombre),
        correo_electronico: texto(body.correo_electronico),
        telefono: body.telefono === undefined || body.telefono === null ? null : String(body.telefono),
        tipo_rol: texto(body.tipo_rol),
        password,
      },
      sesion,
    );
    return json(creado, 201);
  } catch (e) {
    return errorDominio(e);
  }
});
