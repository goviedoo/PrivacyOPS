import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { GET as listarRoute, POST as crearRoute } from "../app/api/v1/usuarios/route";
import { GET as detalleRoute, PATCH as editarRoute } from "../app/api/v1/usuarios/[id]/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// HU-03, HU-04: rutas de cuentas llamadas directamente contra rat_test.
const db = new PrismaClient();
const SA = "UAP-SA";
const OP = "UAP-OP";
const AUD = "UAP-AUD";
const PASS = "Clave-segura-123";

// Handlers envueltos por conPermiso: la firma pública admite (req, ctx) y la ctx se ignora en las colecciones.
const listar = listarRoute as unknown as (req: Request) => Promise<Response>;
const crear = crearRoute as unknown as (req: Request) => Promise<Response>;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const detalle = detalleRoute as unknown as (req: Request, c: ReturnType<typeof ctx>) => Promise<Response>;
const editar = editarRoute as unknown as (req: Request, c: ReturnType<typeof ctx>) => Promise<Response>;

const cookieDe = async (usuarioId: string, version = 0) => `${COOKIE}=${await crearToken({ usuarioId, version })}`;
const pedido = (url: string, method: string, cookie?: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });

const nuevo = (extra: Record<string, unknown> = {}) => ({
  nombre: "Persona Api",
  correo_electronico: "uap-nueva@rat.local",
  telefono: "+56 9 5555 1234",
  tipo_rol: "OPERATIVO",
  password: PASS,
  password_confirmacion: PASS,
  ...extra,
});

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "uap-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Api" },
    { usuario_id: OP, correo_electronico: "uap-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP Api" },
    { usuario_id: AUD, correo_electronico: "uap-aud@rat.local", tipo_rol: "AUDITOR", nombre: "AUD Api" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...u, password_hash: "x", activo: true, version_sesion: 0 },
      update: {},
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.usuario_administrador.update({ where: { usuario_id: SA }, data: { tipo_rol: "SUPERADMIN", activo: true, version_sesion: 0 } });
  await db.usuario_administrador.update({ where: { usuario_id: OP }, data: { tipo_rol: "OPERATIVO", activo: true, version_sesion: 0 } });
  await db.usuario_administrador.update({ where: { usuario_id: AUD }, data: { tipo_rol: "AUDITOR", activo: true, version_sesion: 0 } });
  await db.usuario_administrador.deleteMany({ where: { correo_electronico: { startsWith: "uap-nueva" } } });
});

afterAll(() => db.$disconnect());

describe("GET /api/v1/usuarios (HU-04 criterio 1)", () => {
  it("401 sin sesión", async () => {
    expect((await listar(pedido("/api/v1/usuarios", "GET"))).status).toBe(401);
  });

  it("403 para OPERATIVO y AUDITOR, con intento DENEGADO auditado", async () => {
    for (const id of [OP, AUD]) {
      const r = await listar(pedido("/api/v1/usuarios", "GET", await cookieDe(id)));
      expect(r.status).toBe(403);
    }
    expect(await db.auditoria.count({ where: { resultado: "DENEGADO", entidad: "usuario" } })).toBe(2);
  });

  it("200 para SUPERADMIN, sin hash ni versión de sesión; filtros válidos", async () => {
    const r = await listar(pedido("/api/v1/usuarios?tipo_rol=AUDITOR&activo=true", "GET", await cookieDe(SA)));
    expect(r.status).toBe(200);
    const body = await r.json();
    // La BD puede traer otras cuentas AUDITOR activas de otros tests: se comprueba que incluye la nuestra y que el filtro se cumple.
    const ids = body.items.map((u: { usuario_id: string }) => u.usuario_id);
    expect(ids).toContain(AUD);
    expect(ids).not.toContain(OP);
    expect(body.items.every((u: { tipo_rol: string; activo: boolean }) => u.tipo_rol === "AUDITOR" && u.activo)).toBe(true);
    expect(JSON.stringify(body)).not.toMatch(/password|version_sesion/);
  });

  it("422 con filtros no válidos", async () => {
    const cookie = await cookieDe(SA);
    const r1 = await listar(pedido("/api/v1/usuarios?tipo_rol=ROOT", "GET", cookie));
    const r2 = await listar(pedido("/api/v1/usuarios?activo=quizas", "GET", cookie));
    expect(r1.status).toBe(422);
    expect((await r1.json()).errors).toHaveProperty("tipo_rol");
    expect(r2.status).toBe(422);
    expect((await r2.json()).errors).toHaveProperty("activo");
  });
});

describe("POST /api/v1/usuarios (HU-03)", () => {
  it("401 sin sesión y 403 para AUDITOR", async () => {
    expect((await crear(pedido("/api/v1/usuarios", "POST", undefined, nuevo()))).status).toBe(401);
    expect((await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(AUD), nuevo()))).status).toBe(403);
  });

  it("201 con la cuenta creada (sin contraseña) y auditoría CREAR_USUARIO sin contraseña", async () => {
    const r = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(SA), nuevo({ correo_electronico: "  UAP-NUEVA@rat.local " })));
    expect(r.status).toBe(201);
    const body = await r.json();
    expect(body).toMatchObject({ correo_electronico: "uap-nueva@rat.local", tipo_rol: "OPERATIVO", activo: true, ultimo_acceso: null });
    expect(body).not.toHaveProperty("password");
    expect(body).not.toHaveProperty("password_hash");
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "CREAR_USUARIO" } });
    expect(a.entidad).toBe("usuario");
    expect(a.entidad_id).toBe(body.usuario_id);
    expect(a.valor_nuevo).not.toContain(PASS);
  });

  it("422 si la confirmación no coincide", async () => {
    const r = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(SA), nuevo({ password_confirmacion: "Otra-clave-456" })));
    expect(r.status).toBe(422);
    expect((await r.json()).errors).toHaveProperty("password_confirmacion");
  });

  it("422 con SUPERADMIN como rol, contraseña débil, correo y nombre inválidos", async () => {
    const r = await crear(
      pedido("/api/v1/usuarios", "POST", await cookieDe(SA), nuevo({ tipo_rol: "SUPERADMIN", password: "corta", password_confirmacion: "corta", correo_electronico: "malo", nombre: "" })),
    );
    expect(r.status).toBe(422);
    const errors = (await r.json()).errors;
    expect(errors).toHaveProperty("tipo_rol");
    expect(errors).toHaveProperty("password");
    expect(errors).toHaveProperty("correo_electronico");
    expect(errors).toHaveProperty("nombre");
  });

  it("409 si el correo ya existe, con errors.correo_electronico", async () => {
    const r = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(SA), nuevo({ correo_electronico: "UAP-OP@rat.local" })));
    expect(r.status).toBe(409);
    expect((await r.json()).errors).toHaveProperty("correo_electronico");
  });

  it("400 si el cuerpo no es un objeto JSON", async () => {
    const r = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(SA), "[1,2]"));
    expect(r.status).toBe(400);
  });
});

describe("GET /api/v1/usuarios/[id] (HU-04)", () => {
  it("200 con la cuenta, 404 si no existe, 403 para OPERATIVO", async () => {
    const cookie = await cookieDe(SA);
    const ok = await detalle(pedido(`/api/v1/usuarios/${OP}`, "GET", cookie), ctx(OP));
    expect(ok.status).toBe(200);
    expect((await ok.json()).usuario_id).toBe(OP);
    expect((await detalle(pedido("/api/v1/usuarios/NO", "GET", cookie), ctx("NO"))).status).toBe(404);
    expect((await detalle(pedido(`/api/v1/usuarios/${AUD}`, "GET", await cookieDe(OP)), ctx(AUD))).status).toBe(403);
  });
});

describe("PATCH /api/v1/usuarios/[id] (HU-04)", () => {
  it("cambia el rol, audita CAMBIAR_ROL y la sesión previa del usuario deja de valer", async () => {
    const tokenAud = await cookieDe(AUD, 0);
    const r = await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", await cookieDe(SA), { tipo_rol: "OPERATIVO" }), ctx(AUD));
    expect(r.status).toBe(200);
    expect((await r.json()).tipo_rol).toBe("OPERATIVO");
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "CAMBIAR_ROL" } });
    expect([a.valor_anterior, a.valor_nuevo]).toEqual(["AUDITOR", "OPERATIVO"]);

    // Con el token viejo ya no hay sesión: la siguiente petición responde 401.
    expect((await listar(pedido("/api/v1/usuarios", "GET", tokenAud))).status).toBe(401);
  });

  it("desactiva con DESACTIVAR_USUARIO e invalida sesiones; reactivar audita ACTIVAR_USUARIO", async () => {
    const r = await editar(pedido(`/api/v1/usuarios/${OP}`, "PATCH", await cookieDe(SA), { activo: false }), ctx(OP));
    expect(r.status).toBe(200);
    expect((await r.json()).activo).toBe(false);
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: OP } })).version_sesion).toBe(1);
    expect(await db.auditoria.count({ where: { accion: "DESACTIVAR_USUARIO" } })).toBe(1);
    expect((await editar(pedido(`/api/v1/usuarios/${OP}`, "PATCH", await cookieDe(SA), { activo: true }), ctx(OP))).status).toBe(200);
    expect(await db.auditoria.count({ where: { accion: "ACTIVAR_USUARIO" } })).toBe(1);
  });

  it("422 al desactivar la propia cuenta", async () => {
    const r = await editar(pedido(`/api/v1/usuarios/${SA}`, "PATCH", await cookieDe(SA), { activo: false }), ctx(SA));
    expect(r.status).toBe(422);
    expect((await r.json()).errors).toHaveProperty("activo");
  });

  it("422 al cambiar el rol de un SUPERADMIN o asignar SUPERADMIN", async () => {
    const otro = "UAP-SA-2";
    await db.usuario_administrador.upsert({
      where: { usuario_id: otro },
      create: { usuario_id: otro, correo_electronico: "uap-sa2@rat.local", tipo_rol: "SUPERADMIN", password_hash: "x", activo: true },
      update: { tipo_rol: "SUPERADMIN", activo: true },
    });
    const r1 = await editar(pedido(`/api/v1/usuarios/${otro}`, "PATCH", await cookieDe(SA), { tipo_rol: "AUDITOR" }), ctx(otro));
    const r2 = await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", await cookieDe(SA), { tipo_rol: "SUPERADMIN" }), ctx(AUD));
    expect(r1.status).toBe(422);
    expect(r2.status).toBe(422);
  });

  it("con dos SUPERADMIN activos, uno puede desactivar al otro, pero no a sí mismo (422)", async () => {
    // Por HTTP el actor es siempre un SUPERADMIN activo, así que la regla de "última cuenta" (409) solo se alcanza
    // con concurrencia o desde el servicio (ver servicio.integration.test.ts). Aquí se comprueba el caso real.
    await db.usuario_administrador.upsert({
      where: { usuario_id: "UAP-SA-2" },
      create: { usuario_id: "UAP-SA-2", correo_electronico: "uap-sa2@rat.local", tipo_rol: "SUPERADMIN", password_hash: "x", activo: true },
      update: { tipo_rol: "SUPERADMIN", activo: true, version_sesion: 0 },
    });
    const otro = await editar(pedido("/api/v1/usuarios/UAP-SA-2", "PATCH", await cookieDe(SA), { activo: false }), ctx("UAP-SA-2"));
    expect(otro.status).toBe(200);
    const yo = await editar(pedido(`/api/v1/usuarios/${SA}`, "PATCH", await cookieDe(SA), { activo: false }), ctx(SA));
    expect(yo.status).toBe(422);
    await db.usuario_administrador.update({ where: { usuario_id: "UAP-SA-2" }, data: { activo: true } });
  });

  it("409 si el correo pertenece a otra cuenta; 422 con tipos incorrectos", async () => {
    const cookie = await cookieDe(SA);
    const dup = await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", cookie, { correo_electronico: "uap-op@rat.local" }), ctx(AUD));
    expect(dup.status).toBe(409);
    expect((await dup.json()).errors).toHaveProperty("correo_electronico");
    const tipos = await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", cookie, { activo: "no", nombre: 5 }), ctx(AUD));
    expect(tipos.status).toBe(422);
    expect((await tipos.json()).errors).toHaveProperty("activo");
  });

  it("404 si la cuenta no existe; 401 sin sesión; 403 para OPERATIVO", async () => {
    expect((await editar(pedido("/api/v1/usuarios/NO", "PATCH", await cookieDe(SA), { nombre: "x" }), ctx("NO"))).status).toBe(404);
    expect((await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", undefined, { nombre: "x" }), ctx(AUD))).status).toBe(401);
    expect((await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", await cookieDe(OP), { nombre: "x" }), ctx(AUD))).status).toBe(403);
  });
});
