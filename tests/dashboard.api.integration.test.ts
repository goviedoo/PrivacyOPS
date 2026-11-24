import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { GET as dashboardRoute } from "../app/api/v1/dashboard/route";

// HU-33: dashboard por HTTP. Todos los roles consultan; los indicadores RAT solo para quien consulta RAT.
const db = new PrismaClient();
const SA = "UDB-SA";
const AUD = "UDB-AUD";
const OP = "UDB-OP";

const dashboard = dashboardRoute as unknown as (req: Request) => Promise<Response>;
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const pedido = (cookie?: string) => new Request("http://localhost/api/v1/dashboard", { headers: cookie ? { cookie } : {} });

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "udb-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Dash" },
    { usuario_id: AUD, correo_electronico: "udb-aud@rat.local", tipo_rol: "AUDITOR", nombre: "AUD Dash" },
    { usuario_id: OP, correo_electronico: "udb-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP Dash" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...u, password_hash: "x", activo: true, version_sesion: 0 },
      update: { tipo_rol: u.tipo_rol, activo: true, version_sesion: 0 },
    });
  }
});

afterAll(() => db.$disconnect());

describe("GET /api/v1/dashboard (HU-33)", () => {
  it("401 sin sesión", async () => {
    expect((await dashboard(pedido())).status).toBe(401);
  });

  it("200 para OPERATIVO con la forma del contrato; RAT en ceros (sin permiso sobre RAT)", async () => {
    const r = await dashboard(pedido(await cookieDe(OP)));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toHaveProperty("arco.pendientes");
    expect(body).toHaveProperty("arco.vencidas");
    expect(body).toHaveProperty("arco.por_vencer");
    expect(Array.isArray(body.alertas)).toBe(true);
    // HU-20: el bloque RAT incluye los vencimientos derivados; sin permiso sobre RAT, todo va en cero.
    expect(body.rat).toEqual({ total: 0, borradores: 0, en_revision: 0, aprobados: 0, por_vencer: 0, vencidos: 0 });
  });

  it("200 para AUDITOR y SUPERADMIN con indicadores RAT reales", async () => {
    const esperado = await db.tratamiento.count();
    for (const id of [AUD, SA]) {
      const body = await (await dashboard(pedido(await cookieDe(id)))).json();
      expect(body.rat.total).toBe(esperado);
    }
  });

  it("las alertas no incluyen datos personales del titular", async () => {
    const body = await (await dashboard(pedido(await cookieDe(AUD)))).json();
    for (const a of body.alertas) {
      expect(Object.keys(a).sort()).toEqual(["criticidad", "referencia", "tipo", "titulo"]);
    }
  });
});
