import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken, invalidarSesiones, sesionDeRequest } from "../src/lib/auth";
import { registrar } from "../src/lib/auditoria";
import { POST as login } from "../app/api/v1/auth/login/route";
import { POST as logout } from "../app/api/v1/auth/logout/route";
import { GET as listarRatRoute } from "../app/api/v1/rat/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// Sesiones contra la BD de pruebas (global-setup la reconstruye). HU-01, HU-02, HU-04, HU-05, HU-34.
const db = new PrismaClient();
const PASS = "clave-sesion-123";
const SA = "SES-SA";
const OP = "SES-OP";
const INACTIVO = "SES-INACTIVO";

// El GET de RAT va envuelto por conPermiso (firma con contexto): se llama con la firma de petición sola.
const listarRat = listarRatRoute as unknown as (req: Request) => Promise<Response>;

const cookieDe = (token: string) => `${COOKIE}=${token}`;
const tokenDe = (usuarioId: string, version = 0) => crearToken({ usuarioId, version });
const pedido = (url: string, method: string, cookie?: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

beforeAll(async () => {
  const passwordHash = await hash(PASS, 4);
  const base = [
    { usuario_id: SA, correo_electronico: "sesion-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "Super Test" },
    { usuario_id: OP, correo_electronico: "sesion-op@rat.local", tipo_rol: "OPERATIVO", nombre: "Operativo Test" },
    { usuario_id: INACTIVO, correo_electronico: "sesion-inactivo@rat.local", tipo_rol: "AUDITOR", nombre: "Inactivo Test" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: u.correo_electronico },
      create: { ...u, password_hash: passwordHash },
      update: {},
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  // Estado inicial de cada caso: roles y versiones de origen (un test puede cambiarlos).
  await db.usuario_administrador.update({ where: { usuario_id: SA }, data: { tipo_rol: "SUPERADMIN", version_sesion: 0, activo: true } });
  await db.usuario_administrador.update({ where: { usuario_id: OP }, data: { tipo_rol: "OPERATIVO", version_sesion: 0, activo: true } });
  await db.usuario_administrador.update({ where: { usuario_id: INACTIVO }, data: { activo: false, version_sesion: 0 } });
  // Los login fallidos de este archivo no deben acumular bloqueo entre casos.
  await db.usuario_administrador.updateMany({
    where: { usuario_id: { in: [SA, OP, INACTIVO] } },
    data: { intentos_fallidos: 0, bloqueado_hasta: null },
  });
});

afterAll(() => db.$disconnect());

describe("sesión verificada en servidor (HU-04, HU-02)", () => {
  it("token con la versión vigente: sesión con usuarioId, rol y nombre leídos de la BD", async () => {
    const s = await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: cookieDe(await tokenDe(SA)) } }));
    expect(s).toEqual({ usuarioId: SA, rol: "SUPERADMIN", nombre: "Super Test" });
  });

  it("versión distinta a la de la BD: sesión null y 401 en la API", async () => {
    const viejo = cookieDe(await tokenDe(OP, 0));
    await invalidarSesiones(OP);
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: viejo } }))).toBeNull();
    expect((await listarRat(pedido("/api/v1/rat", "GET", viejo))).status).toBe(401);
  });

  it("usuario inactivo: sesión null aunque la versión coincida", async () => {
    const t = cookieDe(await tokenDe(INACTIVO, 0));
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: t } }))).toBeNull();
  });

  it("usuario inexistente o cookie basura: sesión null", async () => {
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: cookieDe(await tokenDe("NO-EXISTE", 0)) } }))).toBeNull();
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: cookieDe("no.es.jwt") } }))).toBeNull();
  });

  it("el rol sale de la BD: un cambio de rol aplica con el mismo token", async () => {
    const t = cookieDe(await tokenDe(OP, 0));
    await db.usuario_administrador.update({ where: { usuario_id: OP }, data: { tipo_rol: "AUDITOR" } });
    const s = await sesionDeRequest(new Request("http://localhost/", { headers: { cookie: t } }));
    expect(s?.rol).toBe("AUDITOR");
  });
});

describe("login (HU-01)", () => {
  it("usuario inactivo con la contraseña correcta: 401 con el mensaje genérico y auditoría FALLIDO", async () => {
    const r = await login(pedido("/api/v1/auth/login", "POST", undefined, { email: "sesion-inactivo@rat.local", password: PASS }));
    expect(r.status).toBe(401);
    expect(await r.json()).toEqual({ error: "Credenciales inválidas" });
    const filas = await db.auditoria.findMany({ where: { usuario_id: INACTIVO } });
    expect(filas.map((f) => [f.accion, f.resultado])).toEqual([["LOGIN_FALLIDO", "FALLIDO"]]);
  });

  it("contraseña incorrecta de un correo existente: 401 y auditoría FALLIDO", async () => {
    const r = await login(pedido("/api/v1/auth/login", "POST", undefined, { email: "sesion-op@rat.local", password: "clave-mala-999" }));
    expect(r.status).toBe(401);
    expect((await db.auditoria.findMany({ where: { usuario_id: OP, resultado: "FALLIDO" } })).length).toBe(1);
  });

  it("correo inexistente: 401 sin auditoría (no hay usuario_id que registrar)", async () => {
    const r = await login(pedido("/api/v1/auth/login", "POST", undefined, { email: "nadie@rat.local", password: PASS }));
    expect(r.status).toBe(401);
    expect(await db.auditoria.count()).toBe(0);
  });

  it("inicio exitoso: actualiza ultimo_acceso, audita EXITO y la cookie es una sesión válida", async () => {
    const r = await login(pedido("/api/v1/auth/login", "POST", undefined, { email: "sesion-op@rat.local", password: PASS }));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ id: OP, email: "sesion-op@rat.local", rol: "OPERATIVO" });
    const u = await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: OP } });
    expect(u.ultimo_acceso).not.toBeNull();
    const filas = await db.auditoria.findMany({ where: { usuario_id: OP } });
    expect(filas.map((f) => [f.accion, f.resultado])).toEqual([["INICIO_SESION", "EXITO"]]);
    const cookie = (r.headers.get("set-cookie") ?? "").split(";")[0];
    expect((await sesionDeRequest(new Request("http://localhost/", { headers: { cookie } })))?.usuarioId).toBe(OP);
  });
});

describe("logout (HU-02)", () => {
  it("invalida el token en servidor, audita el cierre y borra la cookie", async () => {
    const cookie = cookieDe(await tokenDe(SA, 0));
    const r = await logout(pedido("/api/v1/auth/logout", "POST", cookie), {});
    expect(r.headers.get("set-cookie")).toMatch(/rat_session=;/);
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie } }))).toBeNull();
    const u = await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: SA } });
    expect(u.version_sesion).toBe(1);
    const filas = await db.auditoria.findMany({ where: { usuario_id: SA } });
    expect(filas.map((f) => f.accion)).toEqual(["CIERRE_SESION"]);
  });

  it("con Origin ajeno responde 403 y no invalida la sesión ni audita", async () => {
    const cookie = cookieDe(await tokenDe(SA, 0));
    const r = await logout(new Request("http://localhost/api/v1/auth/logout", { method: "POST", headers: { cookie, origin: "https://evil.example" } }), {});
    expect(r.status).toBe(403);
    expect(await sesionDeRequest(new Request("http://localhost/", { headers: { cookie } }))).not.toBeNull();
    expect(await db.auditoria.count({ where: { usuario_id: SA, accion: "CIERRE_SESION" } })).toBe(0);
  });

  it("sin sesión válida solo borra la cookie y no audita", async () => {
    const r = await logout(pedido("/api/v1/auth/logout", "POST", cookieDe("basura")), {});
    expect(r.headers.get("set-cookie")).toMatch(/rat_session=;/);
    expect(await db.auditoria.count()).toBe(0);
  });
});

describe("permisos en rutas (HU-05)", () => {
  it("OPERATIVO recibe 403 en RAT y queda registrado como DENEGADO", async () => {
    const r = await listarRat(pedido("/api/v1/rat", "GET", cookieDe(await tokenDe(OP, 0))));
    expect(r.status).toBe(403);
    const filas = await db.auditoria.findMany({ where: { usuario_id: OP } });
    expect(filas.map((f) => [f.accion, f.entidad, f.resultado])).toEqual([["ACCESO_DENEGADO gestionar", "rat", "DENEGADO"]]);
  });

  it("sin cookie no hay usuario que auditar: 401 y sin filas", async () => {
    expect((await listarRat(pedido("/api/v1/rat", "GET"))).status).toBe(401);
    expect(await db.auditoria.count()).toBe(0);
  });
});

describe("auditoría inmutable (HU-34 criterio 4)", () => {
  it("la BD rechaza UPDATE y DELETE sobre auditoria", async () => {
    const fila = await registrar({ usuarioId: SA, accion: "PRUEBA", entidad: "usuario", entidadId: SA });
    expect(fila.resultado).toBe("EXITO");
    expect(fila.origen).toBe("WEB");
    await expect(db.auditoria.update({ where: { auditoria_id: fila.auditoria_id }, data: { accion: "EDITADA" } })).rejects.toThrow(/inmutable/);
    await expect(db.auditoria.delete({ where: { auditoria_id: fila.auditoria_id } })).rejects.toThrow(/inmutable/);
    expect((await db.auditoria.findUniqueOrThrow({ where: { auditoria_id: fila.auditoria_id } })).accion).toBe("PRUEBA");
  });
});
