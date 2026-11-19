import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { POST as crearRoute } from "../app/api/v1/arco/route";
import { DELETE as liberarRoute, POST as tomarRoute } from "../app/api/v1/arco/[id]/activo/route";

// Handlers llamados directamente contra rat_test (reconstruida por global-setup.ts).
const db = new PrismaClient();
const ADMIN = "USR-ARCO-API";

const body = () => ({
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez Soto",
  correo_titular: "ana@ejemplo.cl",
  soli_tipo: "Acceso",
  descripcion: "Quiero acceder a mis datos.",
  politica_aceptada: true,
});
const postPublico = (b: unknown) =>
  crearRoute(new Request("http://localhost/api/v1/arco", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof b === "string" ? b : JSON.stringify(b),
  }));
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const conSesionDe = async (usuario: string) => {
  const token = await crearToken({ usuarioId: usuario, rol: "ADMIN" });
  return { cookie: `${COOKIE}=${token}` };
};
const pedido = (cookie: string | undefined, method: string) =>
  new Request("http://localhost/api/v1/arco/x/activo", { method, headers: cookie ? { cookie } : {} });

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: "arco-api@rat.local" },
    create: { usuario_id: ADMIN, correo_electronico: "arco-api@rat.local", tipo_rol: "ADMIN", password_hash: "x" },
    update: {},
  });
});

beforeEach(async () => {
  await db.auditoria.deleteMany();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
});

afterAll(() => db.$disconnect());

describe("API ARCO", () => {
  it("POST público crea la solicitud sin sesión (201) y no expone datos del titular", async () => {
    const r = await postPublico(body());
    expect(r.status).toBe(201);
    const json = await r.json();
    expect(json.numero_caso).toMatch(/^ARCO-/);
    expect(json.fecha_hora_limite).toBeDefined();
    expect(json).not.toHaveProperty("rut");
    expect(json).not.toHaveProperty("correo_titular");
  });

  it("POST público con datos inválidos responde 422 con errores por campo", async () => {
    const r = await postPublico({ ...body(), rut: "12.345.678-4" });
    expect(r.status).toBe(422);
    expect((await r.json()).errors).toHaveProperty("rut");
  });

  it("POST público con JSON roto responde 400", async () => {
    expect((await postPublico("{no-json")).status).toBe(400);
  });

  it("tomar y liberar exigen sesión (401)", async () => {
    const id = (await (await postPublico(body())).json()).solicitud_arco_id as string;
    expect((await tomarRoute(pedido(undefined, "POST"), ctx(id))).status).toBe(401);
    expect((await liberarRoute(pedido(undefined, "DELETE"), ctx(id))).status).toBe(401);
  });

  it("tomar con sesión (200), segunda toma de otro administrador (409)", async () => {
    const id = (await (await postPublico(body())).json()).solicitud_arco_id as string;
    const otro = await conSesionDe("USR-OTRO");
    await db.usuario_administrador.upsert({
      where: { correo_electronico: "otro-api@rat.local" },
      create: { usuario_id: "USR-OTRO", correo_electronico: "otro-api@rat.local", tipo_rol: "ADMIN", password_hash: "x" },
      update: {},
    });

    expect((await tomarRoute(pedido((await conSesionDe(ADMIN)).cookie, "POST"), ctx(id))).status).toBe(200);
    expect((await tomarRoute(pedido(otro.cookie, "POST"), ctx(id))).status).toBe(409);
  });

  it("solicitud inexistente: 404", async () => {
    const r = await tomarRoute(pedido((await conSesionDe(ADMIN)).cookie, "POST"), ctx("NO-EXISTE"));
    expect(r.status).toBe(404);
  });
});
