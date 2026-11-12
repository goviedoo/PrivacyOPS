import { prisma } from "@/lib/prisma";
import { autenticar, COOKIE, cookieOpciones, crearToken, DURACION_S } from "@/lib/auth";
import { json, leerBody } from "@/lib/api";

// HU-01: valida formato antes de consultar la base; la respuesta indica el requisito incumplido por campo.
export async function POST(req: Request) {
  const body = await leerBody(req);
  if (!body) return json({ error: "JSON inválido" }, 400);
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body.password === "string" ? body.password : "";

  const errors: Record<string, string> = {};
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Ingresa un correo válido";
  if (password.length < 8) errors.password = "La contraseña debe tener al menos 8 caracteres";
  if (Object.keys(errors).length) return json({ error: "Datos no válidos", errors }, 422);

  const u = await autenticar(prisma, email, password);
  if (!u) return json({ error: "Credenciales inválidas" }, 401);

  const res = json({ id: u.usuario_id, email: u.correo_electronico, rol: u.tipo_rol });
  res.cookies.set(COOKIE, await crearToken({ usuarioId: u.usuario_id, rol: u.tipo_rol }), cookieOpciones(DURACION_S));
  return res;
}
