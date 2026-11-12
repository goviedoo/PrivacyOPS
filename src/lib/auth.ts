import { compare } from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { jwtVerify, SignJWT } from "jose";
import { cookies } from "next/headers";
import { json } from "./api";

export const COOKIE = "rat_session";
export const DURACION_S = 8 * 3600; // Max-Age de la cookie (segundos)

export type Sesion = { usuarioId: string; rol: string };

// Lanza si falta el secreto: un token nunca se firma ni verifica con clave vacía.
function clave() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente o menor de 32 caracteres");
  return new TextEncoder().encode(s);
}

// shortcut: sin límite de intentos y sin tiempo constante (sin usuario no se compara hash), cuando haya exposición pública: rate limit y hash dummy.
export async function autenticar(db: PrismaClient, email: string, password: string) {
  const u = await db.usuario_administrador.findUnique({ where: { correo_electronico: email } });
  if (!u || !(await compare(password, u.password_hash))) return null;
  return u;
}

export function crearToken(s: Sesion) {
  return new SignJWT({ rol: s.rol })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(s.usuarioId))
    .setIssuedAt()
    .setExpirationTime("8h") // número en jose = timestamp absoluto, no duración
    .sign(clave());
}

async function leerToken(token: string | undefined): Promise<Sesion | null> {
  if (!token) return null;
  const key = clave();
  try {
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    return { usuarioId: String(payload.sub), rol: String(payload.rol) };
  } catch {
    return null;
  }
}

// Route handlers: lee la cookie del header (funciona también con Request directo en tests).
export function sesionDeRequest(req: Request) {
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return leerToken(m?.[1]);
}

// Server components y layouts (Next 15: cookies() es async).
export async function sesionActual() {
  return leerToken((await cookies()).get(COOKIE)?.value);
}

export function cookieOpciones(maxAge: number) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge,
  };
}

// Envuelve un route handler: 401 sin sesión, si no llama al handler con la sesión.
export function conSesion<C>(h: (req: Request, sesion: Sesion, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    const s = await sesionDeRequest(req);
    if (!s) return json({ error: "No autorizado" }, 401);
    return h(req, s, ctx);
  };
}
