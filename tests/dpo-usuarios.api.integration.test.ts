import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { GET as listarRoute, POST as crearRoute } from "../app/api/v1/usuarios/route";
import { GET as detalleRoute, PATCH as editarRoute } from "../app/api/v1/usuarios/[id]/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// HU-03, HU-04 con rol DPO (mismos permisos de cuentas que SUPERADMIN, salvo sobre cuentas SUPERADMIN).
const db = new PrismaClient();
const SA = "UDP-SA";
const DPO = "USR-DPO-USR";
const OP = "UDP-OP";
const AUD = "UDP-AUD";
const PASS = "Clave-segura-123";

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
  nombre: "Persona DPO Api",
  correo_electronico: "udp-nueva@rat.local",
  telefono: "+56 9 5555 1234",
  tipo_rol: "AUDITOR",
  password: PASS,
  password_confirmacion: PASS,
  ...extra,
});

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "udp-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Api" },
    { usuario_id: DPO, correo_electronico: "udp-dpo@rat.local", tipo_rol: "DPO", nombre: "DPO Api" },
    { usuario_id: OP, correo_electronico: "udp-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP Api" },
    { usuario_id: AUD, correo_electronico: "udp-aud@rat.local", tipo_rol: "AUDITOR", nombre: "AUD Api" },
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
  for (const [id, tipo_rol] of [[SA, "SUPERADMIN"], [DPO, "DPO"], [OP, "OPERATIVO"], [AUD, "AUDITOR"]] as const) {
    await db.usuario_administrador.update({ where: { usuario_id: id }, data: { tipo_rol, activo: true, version_sesion: 0 } });
  }
  await db.usuario_administrador.deleteMany({ where: { correo_electronico: { startsWith: "udp-nueva" } } });
});

afterAll(async () => {
  await db.usuario_administrador.deleteMany({ where: { correo_electronico: { startsWith: "udp-nueva" } } });
  await db.$disconnect();
});

describe("DPO: listado y detalle (HU-04 criterio 1)", () => {
  it("200 en el listado y filtro por rol DPO; 422 si el rol de filtro no existe", async () => {
    const cookie = await cookieDe(DPO);
    const r = await listar(pedido("/api/v1/usuarios?tipo_rol=DPO", "GET", cookie));
    expect(r.status).toBe(200);
    const ids = (await r.json()).items.map((u: { usuario_id: string }) => u.usuario_id);
    expect(ids).toContain(DPO);
    expect(ids).not.toContain(OP);
    expect((await listar(pedido("/api/v1/usuarios?tipo_rol=ROOT", "GET", cookie))).status).toBe(422);
  });

  it("200 en el detalle de una cuenta", async () => {
    const r = await detalle(pedido(`/api/v1/usuarios/${OP}`, "GET", await cookieDe(DPO)), ctx(OP));
    expect(r.status).toBe(200);
    expect((await r.json()).usuario_id).toBe(OP);
  });

  it("403 para AUDITOR y OPERATIVO", async () => {
    expect((await listar(pedido("/api/v1/usuarios", "GET", await cookieDe(AUD)))).status).toBe(403);
    expect((await detalle(pedido(`/api/v1/usuarios/${OP}`, "GET", await cookieDe(OP)), ctx(OP))).status).toBe(403);
  });
});

describe("DPO: alta (HU-03)", () => {
  it("201 creando una cuenta DPO; 422 si intenta asignar SUPERADMIN", async () => {
    const ok = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(DPO), nuevo({ tipo_rol: "DPO" })));
    expect(ok.status).toBe(201);
    expect((await ok.json()).tipo_rol).toBe("DPO");
    const mal = await crear(pedido("/api/v1/usuarios", "POST", await cookieDe(DPO), nuevo({ correo_electronico: "udp-nueva2@rat.local", tipo_rol: "SUPERADMIN" })));
    expect(mal.status).toBe(422);
    expect((await mal.json()).errors).toHaveProperty("tipo_rol");
  });
});

describe("DPO: edición y estado (HU-04)", () => {
  it("cambia el rol de una cuenta y la desactiva; audita con el DPO como actor", async () => {
    const r1 = await editar(pedido(`/api/v1/usuarios/${OP}`, "PATCH", await cookieDe(DPO), { tipo_rol: "AUDITOR" }), ctx(OP));
    expect(r1.status).toBe(200);
    const r2 = await editar(pedido(`/api/v1/usuarios/${OP}`, "PATCH", await cookieDe(DPO), { activo: false }), ctx(OP));
    expect(r2.status).toBe(200);
    expect((await r2.json()).activo).toBe(false);
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "DESACTIVAR_USUARIO" } });
    expect(a.usuario_id).toBe(DPO);
  });

  it("409 al desactivar o editar un SUPERADMIN, aunque haya otro activo; la cuenta sigue activa", async () => {
    await db.usuario_administrador.upsert({
      where: { usuario_id: "UDP-SA-2" },
      create: { usuario_id: "UDP-SA-2", correo_electronico: "udp-sa2@rat.local", tipo_rol: "SUPERADMIN", password_hash: "x", activo: true },
      update: { tipo_rol: "SUPERADMIN", activo: true, version_sesion: 0 },
    });
    const cookie = await cookieDe(DPO);
    const desactivar = await editar(pedido(`/api/v1/usuarios/${SA}`, "PATCH", cookie, { activo: false }), ctx(SA));
    const renombrar = await editar(pedido("/api/v1/usuarios/UDP-SA-2", "PATCH", cookie, { nombre: "Otro" }), ctx("UDP-SA-2"));
    expect(desactivar.status).toBe(409);
    expect(renombrar.status).toBe(409);
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: SA } })).activo).toBe(true);
    expect(await db.auditoria.count({ where: { accion: "DESACTIVAR_USUARIO" } })).toBe(0);
    await db.usuario_administrador.update({ where: { usuario_id: "UDP-SA-2" }, data: { activo: false } });
  });

  it("422 al desactivarse a sí mismo; 422 al asignar SUPERADMIN", async () => {
    const cookie = await cookieDe(DPO);
    expect((await editar(pedido(`/api/v1/usuarios/${DPO}`, "PATCH", cookie, { activo: false }), ctx(DPO))).status).toBe(422);
    expect((await editar(pedido(`/api/v1/usuarios/${AUD}`, "PATCH", cookie, { tipo_rol: "SUPERADMIN" }), ctx(AUD))).status).toBe(422);
  });
});
