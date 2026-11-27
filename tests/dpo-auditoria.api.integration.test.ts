import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { registrar } from "../src/lib/auditoria";
import { GET as auditoriaRoute } from "../app/api/v1/auditoria/route";
import { POST as usuariosRoute } from "../app/api/v1/usuarios/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// HU-34 y HU-05: el DPO consulta la auditoría igual que el SUPERADMIN, y sus acciones quedan registradas.
const db = new PrismaClient();
const SA = "UDA-SA";
const DPO = "USR-DPO-AUD";

const listar = auditoriaRoute as unknown as (req: Request) => Promise<Response>;
const crear = usuariosRoute as unknown as (req: Request) => Promise<Response>;
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const pedido = (query: string, cookie?: string) =>
  new Request(`http://localhost/api/v1/auditoria${query}`, { headers: cookie ? { cookie } : {} });

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "uda-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Dpo Aud" },
    { usuario_id: DPO, correo_electronico: "uda-dpo@rat.local", tipo_rol: "DPO", nombre: "DPO Aud" },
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
  await registrar({ usuarioId: SA, accion: "CAMBIAR_ROL", entidad: "usuario", entidadId: DPO });
  await registrar({ usuarioId: SA, accion: "ACCION_SA", entidad: "rat", entidadId: "RAT-001" });
  await registrar({ usuarioId: DPO, accion: "TOMAR SOL-1", entidad: "arco", entidadId: "SOL-1" });
});

afterAll(async () => {
  await vaciarAuditoriaDePrueba();
  await db.usuario_administrador.deleteMany({ where: { correo_electronico: { startsWith: "uda-nueva" } } });
  await db.$disconnect();
});

describe("GET /api/v1/auditoria para DPO (HU-34, HU-05)", () => {
  it("200 para DPO con la misma forma que SUPERADMIN, incluido el nombre del actor", async () => {
    const r = await listar(pedido("", await cookieDe(DPO)));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toMatchObject({ total: 3, page: 1, pageSize: 20 });
    expect(body.items.map((i: { usuario_nombre: string | null }) => i.usuario_nombre)).toContain("SA Dpo Aud");
  });

  it("filtra por usuario, módulo, acción y fechas", async () => {
    const cookie = await cookieDe(DPO);
    const porUsuario = await (await listar(pedido(`?usuario_id=${DPO}`, cookie))).json();
    expect(porUsuario.total).toBe(1);
    const porModulo = await (await listar(pedido("?modulo=cuentas", cookie))).json();
    expect(porModulo.total).toBe(1);
    const porAccion = await (await listar(pedido("?accion=TOMAR", cookie))).json();
    expect(porAccion.total).toBe(1);
    const enRango = await (await listar(pedido("?desde=2000-01-01&hasta=2100-12-31", cookie))).json();
    expect(enRango.total).toBe(3);
    const futuro = await (await listar(pedido("?desde=2100-01-01", cookie))).json();
    expect(futuro.total).toBe(0);
  });

  it("422 con filtros inválidos (módulo fuera de la lista, fecha inexistente)", async () => {
    const cookie = await cookieDe(DPO);
    for (const q of ["?modulo=DROP_TABLE", "?desde=2026-02-31"]) {
      const r = await listar(pedido(q, cookie));
      expect(r.status, q).toBe(422);
    }
  });

  it("una acción hecha por el DPO (alta de cuenta) queda en la auditoría con su usuario_id", async () => {
    const alta = await crear(
      new Request("http://localhost/api/v1/usuarios", {
        method: "POST",
        headers: { "content-type": "application/json", cookie: await cookieDe(DPO) },
        body: JSON.stringify({
          nombre: "Persona Dpo Aud",
          correo_electronico: "uda-nueva@rat.local",
          tipo_rol: "OPERATIVO",
          password: "Clave-Segura-2026",
          password_confirmacion: "Clave-Segura-2026",
        }),
      }),
    );
    expect(alta.status).toBe(201);

    const body = await (await listar(pedido(`?usuario_id=${DPO}&accion=CREAR_USUARIO`, await cookieDe(SA)))).json();
    expect(body.total).toBe(1);
    expect(body.items[0]).toMatchObject({ usuario_id: DPO, entidad: "usuario", resultado: "EXITO", usuario_nombre: "DPO Aud" });
  });
});
