import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { registrar } from "../src/lib/auditoria";
import { GET as auditoriaRoute } from "../app/api/v1/auditoria/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// HU-34: consulta de auditoría por HTTP contra rat_test. SUPERADMIN y AUDITOR consultan; OPERATIVO no.
const db = new PrismaClient();
const SA = "UAU-SA";
const AUD = "UAU-AUD";
const OP = "UAU-OP";

const listar = auditoriaRoute as unknown as (req: Request) => Promise<Response>;
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const pedido = (query: string, cookie?: string) =>
  new Request(`http://localhost/api/v1/auditoria${query}`, { headers: cookie ? { cookie } : {} });

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "uau-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Aud" },
    { usuario_id: AUD, correo_electronico: "uau-aud@rat.local", tipo_rol: "AUDITOR", nombre: "AUD Aud" },
    { usuario_id: OP, correo_electronico: "uau-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP Aud" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...u, password_hash: "x", activo: true, version_sesion: 0 },
      update: { tipo_rol: u.tipo_rol, activo: true, version_sesion: 0 },
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  for (let i = 0; i < 25; i++) {
    await registrar({ usuarioId: SA, accion: `ACCION_${i}`, entidad: "usuario", entidadId: SA });
  }
});

afterAll(() => db.$disconnect());

describe("GET /api/v1/auditoria (HU-34)", () => {
  it("401 sin sesión y 403 para OPERATIVO, con intento DENEGADO auditado", async () => {
    expect((await listar(pedido(""))).status).toBe(401);
    const r = await listar(pedido("", await cookieDe(OP)));
    expect(r.status).toBe(403);
    expect(await db.auditoria.count({ where: { resultado: "DENEGADO", entidad: "auditoria" } })).toBe(1);
  });

  it("200 para AUDITOR con paginación por defecto (20) y forma { items, total, page, pageSize }", async () => {
    const r = await listar(pedido("", await cookieDe(AUD)));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toMatchObject({ total: 25, page: 1, pageSize: 20 });
    expect(body.items).toHaveLength(20);
    expect(body.items[0]).toHaveProperty("usuario_nombre", "SA Aud");
  });

  it("422 con errors.page si el número de página desborda (no 500)", async () => {
    const r = await listar(pedido("?page=99999999999999999999", await cookieDe(SA)));
    expect(r.status).toBe(422);
    expect(await r.json()).toEqual({ error: "Filtro no válido", errors: { page: "Número de página fuera de rango" } });
  });

  it("200 para SUPERADMIN; page y pageSize respetan el máximo de 100", async () => {
    const cookie = await cookieDe(SA);
    const p2 = await (await listar(pedido("?page=2&pageSize=10", cookie))).json();
    expect(p2.items).toHaveLength(10);
    expect(p2.page).toBe(2);
    const grande = await listar(pedido("?pageSize=101", cookie));
    expect(grande.status).toBe(422);
    expect((await grande.json()).errors).toHaveProperty("pageSize");
  });

  it("filtra por usuario, módulo y acción", async () => {
    await registrar({ usuarioId: AUD, accion: "CAMBIAR_ROL", entidad: "usuario", entidadId: OP });
    const cookie = await cookieDe(SA);
    const porUsuario = await (await listar(pedido(`?usuario_id=${AUD}`, cookie))).json();
    expect(porUsuario.total).toBe(1);
    const porAccion = await (await listar(pedido("?accion=CAMBIAR", cookie))).json();
    expect(porAccion.total).toBe(1);
    const porModulo = await (await listar(pedido("?modulo=cuentas", cookie))).json();
    expect(porModulo.total).toBe(26);
  });

  it("422 con fechas inválidas, módulo fuera de la lista, page < 1 o rango invertido", async () => {
    const cookie = await cookieDe(SA);
    for (const q of ["?desde=no-es-fecha", "?hasta=32-13-2026", "?hasta=2026-02-31", "?desde=2026-02-30", "?modulo=DROP_TABLE", "?modulo=usuario", "?page=0", "?pageSize=0", "?desde=2026-02-01&hasta=2026-01-01"]) {
      const r = await listar(pedido(q, cookie));
      expect(r.status, q).toBe(422);
      expect(Object.keys((await r.json()).errors).length, q).toBeGreaterThan(0);
    }
  });

  it("un intento de inyección en el filtro no altera la consulta", async () => {
    const r = await listar(pedido("?accion=' OR '1'='1", await cookieDe(SA)));
    expect(r.status).toBe(200);
    expect((await r.json()).total).toBe(0);
  });
});
