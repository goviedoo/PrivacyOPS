import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { POST as invitarRoute } from "../app/api/v1/rat/[id]/consentimientos/route";
import { POST as busquedaRoute } from "../app/api/v1/consentimientos/busqueda/route";
import { POST as respuestaRoute } from "../app/api/v1/consentimientos/[id]/respuesta/route";
import { POST as revocacionRoute } from "../app/api/v1/consentimientos/[id]/revocacion/route";
import { MAX_FALLOS } from "../src/modules/consentimiento/publico";
import { crearRat } from "../src/modules/rat/service";

// Handlers llamados directamente contra rat_test. RAT de marketing (F09): su base sugerida es el consentimiento.
const db = new PrismaClient();
const DPO = "USR-CAPI-DPO";
const OPERATIVO = "USR-CAPI-OP";
let RAT = "";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const cookie = async (u: string) => `${COOKIE}=${await crearToken({ usuarioId: u, version: 0 })}`;
const pedido = (url: string, datos: unknown, headers: Record<string, string> = {}) =>
  new Request(`http://localhost${url}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(datos) });
const titular = { rut: "12.345.678-5", nombre_completo: "María Paz González", correo_titular: "maria@correo.cl" };
const yo = { rut: "12345678-5", correo: "maria@correo.cl" };

async function limpiar() {
  await db.consentimiento.deleteMany();
  await db.referencia_evidencia.deleteMany();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  await db.tratamiento.deleteMany();
}

beforeAll(async () => {
  for (const [id, rol] of [[DPO, "DPO"], [OPERATIVO, "OPERATIVO"]] as const) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: `${id.toLowerCase()}@rat.local` },
      create: { usuario_id: id, correo_electronico: `${id.toLowerCase()}@rat.local`, tipo_rol: rol, password_hash: "x" },
      update: {},
    });
  }
});

beforeEach(async () => {
  await limpiar();
  RAT = (await crearRat(db, {
    proceso: "Marketing", actividad_tratamiento: "Boletín", descripcion: "Boletín", area_propietaria: "Área API consentimiento",
    responsable_interno: "Resp", cat_finalidad_id: "F09", finalidad_especifica: "Enviar boletín", cat_categoria_titular_id: "T02",
    categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
    sistemas: "Sistema", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
    fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
    medio_informacion: "Cláusula contractual", canal_derechos: "correo",
  }, DPO)).tratamiento_id;
});

afterAll(async () => {
  await limpiar();
  await db.$disconnect();
});

describe("API de consentimiento", () => {
  it("invitar exige sesión y permiso sobre RAT", async () => {
    expect((await invitarRoute(pedido(`/api/v1/rat/${RAT}/consentimientos`, titular), ctx(RAT))).status).toBe(401);
    const op = await invitarRoute(pedido(`/api/v1/rat/${RAT}/consentimientos`, titular, { cookie: await cookie(OPERATIVO) }), ctx(RAT));
    expect(op.status).toBe(403);
    const ok = await invitarRoute(pedido(`/api/v1/rat/${RAT}/consentimientos`, titular, { cookie: await cookie(DPO) }), ctx(RAT));
    expect(ok.status).toBe(201);
  });

  it("flujo público: buscar, aceptar y revocar", async () => {
    const inv = await invitarRoute(pedido(`/api/v1/rat/${RAT}/consentimientos`, titular, { cookie: await cookie(DPO) }), ctx(RAT));
    const { consentimiento_id: id } = await inv.json();
    const ip = { "x-forwarded-for": "10.0.0.1" };

    const b = await busquedaRoute(pedido("/api/v1/consentimientos/busqueda", yo, ip), ctx(""));
    expect(b.status).toBe(200);
    expect((await b.json()).solicitudes[0].estado).toBe("PENDIENTE");

    const r = await respuestaRoute(pedido(`/api/v1/consentimientos/${id}/respuesta`, { ...yo, decision: "ACEPTAR" }, ip), ctx(id));
    expect(r.status).toBe(200);
    const v = await revocacionRoute(pedido(`/api/v1/consentimientos/${id}/revocacion`, { ...yo, motivo: "No" }, ip), ctx(id));
    expect(v.status).toBe(200);
    expect((await v.json()).estado).toBe("REVOCADO");
  });

  it("tras MAX_FALLOS datos que no coinciden, la IP recibe 429", async () => {
    const ip = { "x-forwarded-for": "10.9.9.9" };
    for (let i = 0; i < MAX_FALLOS; i++) {
      const r = await busquedaRoute(pedido("/api/v1/consentimientos/busqueda", { rut: "12345678-5", correo: "no@correo.cl" }, ip), ctx(""));
      expect(r.status).toBe(422);
    }
    const bloqueada = await busquedaRoute(pedido("/api/v1/consentimientos/busqueda", yo, ip), ctx(""));
    expect(bloqueada.status).toBe(429);
    const otraIp = await busquedaRoute(pedido("/api/v1/consentimientos/busqueda", yo, { "x-forwarded-for": "10.9.9.8" }), ctx(""));
    expect(otraIp.status).toBe(422); // no tiene solicitudes, pero no está bloqueada
  });
});
