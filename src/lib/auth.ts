import { compare } from "bcryptjs";
import type { Prisma, PrismaClient, usuario_administrador } from "@prisma/client";
import { jwtVerify, SignJWT } from "jose";
import { cache } from "react";
import { cookies } from "next/headers";
import { json } from "./api";
import { registrar } from "./auditoria";
import { prisma } from "./prisma";

export const COOKIE = "rat_session";
export const DURACION_S = 8 * 3600; // Max-Age de la cookie (segundos)

// Sesión verificada contra la BD en cada petición: el rol sale de usuario_administrador.tipo_rol, no del token.
export type Sesion = { usuarioId: string; rol: string; nombre: string };

// Lanza si falta el secreto: un token nunca se firma ni verifica con clave vacía.
function clave() {
  const s = process.env.SESSION_SECRET;
  if (!s || s.length < 32) throw new Error("SESSION_SECRET ausente o menor de 32 caracteres");
  return new TextEncoder().encode(s);
}

// SEC-03: hash bcrypt (coste 12, igual que scripts/seed-admin.ts) de una contraseña descartable.
// Se compara siempre, exista o no el correo, para que el tiempo de respuesta no revele qué correos existen.
const HASH_FICTICIO = "$2b$12$e8.PaTKuHkHMlmBiq5Fe6.Fd/pYaydpcT.n7XHwZCDqnJHpjpV4gy";

// Límite de intentos (por cuenta): tras MAX_INTENTOS fallos consecutivos, la cuenta queda bloqueada DURACION_BLOQUEO_MS.
export const MAX_INTENTOS = 3;
export const DURACION_BLOQUEO_MS = 15 * 60 * 1000;
export const MENSAJE_BLOQUEO = "Demasiados intentos fallidos. Inténtalo de nuevo en 15 minutos.";

// inexistente: no hay cuenta (no hay bloqueo ni usuario que auditar).
// bloqueada: la cuenta está bloqueada; no se comprueba la contraseña.
// credenciales: contraseña incorrecta o cuenta inactiva (mismo fallo genérico para la ruta).
export type ResultadoLogin =
  | { ok: true; usuario: usuario_administrador }
  | { ok: false; motivo: "inexistente" }
  | { ok: false; motivo: "bloqueada" | "credenciales"; usuarioId: string };

// Incremento atómico del contador; si llega a MAX_INTENTOS, bloquea y reinicia el contador en un UPDATE condicionado.
// Si dos fallos concurrentes llegan al límite, el segundo UPDATE no encuentra filas con >= MAX_INTENTOS: el bloqueo ya está puesto.
async function registrarFallo(db: PrismaClient, usuarioId: string, ahora: Date) {
  await db.usuario_administrador.update({ where: { usuario_id: usuarioId }, data: { intentos_fallidos: { increment: 1 } } });
  await db.usuario_administrador.updateMany({
    where: { usuario_id: usuarioId, intentos_fallidos: { gte: MAX_INTENTOS } },
    data: { intentos_fallidos: 0, bloqueado_hasta: new Date(ahora.getTime() + DURACION_BLOQUEO_MS) },
  });
}

// Nota: el límite va por cuenta existente. Con cuenta bloqueada se responde 429 sin comprobar la contraseña,
// así que un 429 solo aparece para correos existentes (trade-off de enumeración documentado en la ruta de login).
// Cuenta inactiva: cuenta como fallo (401 genérico, HU-04 criterio 5); también consume intentos.
// Un acceso correcto (fuera de bloqueo) reinicia intentos_fallidos y bloqueado_hasta.
export async function autenticar(db: PrismaClient, email: string, password: string, ahora: Date = new Date()): Promise<ResultadoLogin> {
  const u = await db.usuario_administrador.findUnique({ where: { correo_electronico: email } });
  if (!u) {
    await compare(password, HASH_FICTICIO); // mismo coste de bcrypt que un correo existente (tiempos)
    return { ok: false, motivo: "inexistente" };
  }
  if (u.bloqueado_hasta && u.bloqueado_hasta.getTime() > ahora.getTime()) {
    return { ok: false, motivo: "bloqueada", usuarioId: u.usuario_id };
  }
  const coincide = await compare(password, u.password_hash);
  if (!coincide || !u.activo) {
    await registrarFallo(db, u.usuario_id, ahora);
    return { ok: false, motivo: "credenciales", usuarioId: u.usuario_id };
  }
  if (u.intentos_fallidos > 0 || u.bloqueado_hasta) {
    await db.usuario_administrador.update({ where: { usuario_id: u.usuario_id }, data: { intentos_fallidos: 0, bloqueado_hasta: null } });
  }
  return { ok: true, usuario: u };
}

// El token lleva sub (usuario) y version (version_sesion en el momento de emitirlo).
export function crearToken(s: { usuarioId: string; version: number }) {
  return new SignJWT({ version: s.version })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(String(s.usuarioId))
    .setIssuedAt()
    .setExpirationTime("8h") // número en jose = timestamp absoluto, no duración
    .sign(clave());
}

// Válida firma y expiración, y luego la BD: sin usuario, inactivo o con version_sesion distinta, no hay sesión.
async function leerToken(token: string | undefined): Promise<Sesion | null> {
  if (!token) return null;
  const key = clave();
  let payload: Record<string, unknown>;
  try {
    ({ payload } = await jwtVerify(token, key, { algorithms: ["HS256"] }));
  } catch {
    return null;
  }
  if (typeof payload.version !== "number") return null;
  const u = await prisma.usuario_administrador.findUnique({
    where: { usuario_id: String(payload.sub) },
    select: { usuario_id: true, tipo_rol: true, nombre: true, activo: true, version_sesion: true },
  });
  if (!u || !u.activo || u.version_sesion !== payload.version) return null;
  return { usuarioId: u.usuario_id, rol: u.tipo_rol, nombre: u.nombre };
}

// Invalida todas las sesiones del usuario (HU-02 criterio 2, HU-04 criterios 4 y 6): incrementa version_sesion.
// Los tokens emitidos antes dejan de verificarse en la siguiente petición.
export async function invalidarSesiones(usuarioId: string, db: Pick<Prisma.TransactionClient, "usuario_administrador"> = prisma) {
  await db.usuario_administrador.update({ where: { usuario_id: usuarioId }, data: { version_sesion: { increment: 1 } } });
}

// Route handlers: lee la cookie del header (funciona también con Request directo en tests).
export function sesionDeRequest(req: Request) {
  const m = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return leerToken(m?.[1]);
}

// Server components y layouts (Next 15: cookies() es async). I: cache() de React deduplica la verificación
// dentro de una misma petición (layout y página consultan la sesión una sola vez). Solo para server components.
export const sesionActual = cache(async () => leerToken((await cookies()).get(COOKIE)?.value));

// Cierre de sesión: invalida en servidor y audita (HU-02 criterio 5). La cookie la borra quien llama.
export async function cerrarSesionDe(usuarioId: string) {
  await prisma.$transaction(async (tx) => {
    await invalidarSesiones(usuarioId, tx);
    await registrar({ usuarioId, accion: "CIERRE_SESION", entidad: "usuario", entidadId: usuarioId }, tx);
  });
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

// CSRF: un navegador envía Origin en las mutaciones. Si viene y no es el origen de la propia petición, se rechaza.
// Sin cabecera Origin se deja pasar (clientes no navegador y tests). GET y HEAD no mutan, no se comprueban.
export function origenPermitido(req: Request): boolean {
  if (req.method === "GET" || req.method === "HEAD") return true;
  const origen = req.headers.get("origin");
  if (origen === null) return true;
  let hostOrigen: string;
  try {
    hostOrigen = new URL(origen).host;
  } catch {
    return false; // "null" u Origin malformado.
  }
  return hostOrigen === hostDeLaPeticion(req);
}

// Host al que el navegador dirigió la petición. Detrás de un túnel o proxy (Cloudflare, Caddy, Nginx), req.url
// es la dirección interna (localhost:3000) y el host público llega en X-Forwarded-Host o Host. Una página ajena
// no puede fijar esas cabeceras en el navegador de la víctima, así que compararlas con Origin sigue frenando CSRF.
function hostDeLaPeticion(req: Request): string {
  const reenviado = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim();
  return reenviado || req.headers.get("host") || new URL(req.url).host;
}

// Envuelve un route handler que muta con cookie de sesión: 403 si el Origin no es válido, sin ejecutar el handler.
export function conOrigenValido<C>(h: (req: Request, ctx: C) => Promise<Response>) {
  return async (req: Request, ctx: C) => {
    if (!origenPermitido(req)) return json({ error: "Origen no permitido" }, 403);
    return h(req, ctx);
  };
}

// Envuelve un route handler: 403 por Origen no válido, 401 sin sesión, si no llama al handler con la sesión.
export function conSesion<C>(h: (req: Request, sesion: Sesion, ctx: C) => Promise<Response>) {
  return conOrigenValido<C>(async (req, ctx) => {
    const s = await sesionDeRequest(req);
    if (!s) return json({ error: "No autorizado" }, 401);
    return h(req, s, ctx);
  });
}
