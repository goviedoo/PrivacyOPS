import { prisma } from "@/lib/prisma";
import { registrar } from "@/lib/auditoria";
import { autenticar, COOKIE, cookieOpciones, crearToken, DURACION_BLOQUEO_MS, DURACION_S, MENSAJE_BLOQUEO } from "@/lib/auth";
import { errorValidacion, json, leerBodyOError } from "@/lib/api";
import { normalizarCorreo, validarCorreo } from "@/lib/validacion-comun";

// HU-01: valida formato antes de consultar la base; la respuesta indica el requisito incumplido por campo.
export async function POST(req: Request) {
  const lectura = await leerBodyOError(req);
  if ("respuesta" in lectura) return lectura.respuesta;
  const body = lectura.body;
  const email = normalizarCorreo(typeof body.email === "string" ? body.email : "");
  const password = typeof body.password === "string" ? body.password : "";

  const errors: Record<string, string> = {};
  if (!email) errors.email = "Ingresa tu correo electrónico";
  else {
    const errCorreo = validarCorreo(email);
    if (errCorreo) errors.email = errCorreo;
  }
  if (!password) errors.password = "Ingresa tu contraseña";
  else if (password.length < 8) errors.password = "La contraseña debe tener al menos 8 caracteres";
  else if (password.length > 256) errors.password = "La contraseña no puede superar 256 caracteres";
  if (Object.keys(errors).length) return errorValidacion(errors);

  const r = await autenticar(prisma, email, password);
  if (!r.ok) {
    // Cuenta bloqueada (límite de intentos): 429 sin haber comprobado la contraseña. Solo para correos existentes.
    if (r.motivo === "bloqueada") {
      await registrar({ usuarioId: r.usuarioId, accion: "LOGIN_BLOQUEADO", entidad: "usuario", entidadId: r.usuarioId, resultado: "DENEGADO" });
      const res = json({ error: MENSAJE_BLOQUEO }, 429);
      res.headers.set("Retry-After", String(DURACION_BLOQUEO_MS / 1000));
      return res;
    }
    // HU-01 criterio 8: el intento fallido se audita solo si el correo existe (si no, no hay usuario_id).
    if (r.motivo === "credenciales") {
      await registrar({ usuarioId: r.usuarioId, accion: "LOGIN_FALLIDO", entidad: "usuario", entidadId: r.usuarioId, resultado: "FALLIDO" });
    }
    return json({ error: "Credenciales inválidas" }, 401);
  }

  const u = r.usuario;
  await prisma.$transaction(async (tx) => {
    await tx.usuario_administrador.update({ where: { usuario_id: u.usuario_id }, data: { ultimo_acceso: new Date() } });
    await registrar({ usuarioId: u.usuario_id, accion: "INICIO_SESION", entidad: "usuario", entidadId: u.usuario_id }, tx);
  });

  const res = json({ id: u.usuario_id, email: u.correo_electronico, rol: u.tipo_rol });
  res.cookies.set(COOKIE, await crearToken({ usuarioId: u.usuario_id, version: u.version_sesion }), cookieOpciones(DURACION_S));
  return res;
}
