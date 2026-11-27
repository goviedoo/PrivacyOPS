import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { GET as listarRoute, POST as crearRoute } from "../app/api/v1/incidentes/route";
import { GET as detalleRoute } from "../app/api/v1/incidentes/[id]/route";
import { PATCH as estadoRoute } from "../app/api/v1/incidentes/[id]/estado/route";
import { POST as evaluacionRoute } from "../app/api/v1/incidentes/[id]/evaluacion/route";

// HU-24 a HU-27: el DPO tiene los mismos permisos que el Superadministrador sobre incidentes (matriz.ts).
// Handlers contra la base de pruebas (reconstruida por global-setup.ts).
const db = new PrismaClient();
const DPO = "USR-DPO-INC";

type Handler = (...args: unknown[]) => Promise<Response>;
const call = (h: unknown) => h as Handler;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const sinCtx = { params: Promise.resolve({}) };
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const req = (url: string, cookie: string, method = "GET", body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const datosIncidente = {
  tipo: "Acceso no autorizado",
  origen: "Externo",
  fecha_hora: "2026-06-05T12:32:00Z",
  descripcion: "Intentos de acceso a la BD",
  sistemas_afectados: "BD clientes",
  alcance: "1.200 titulares",
  punto_contacto: "seguridad@ejemplo.cl",
  consecuencias: "Posible fraude",
  medidas_inmediatas: "Bloqueo de cuenta",
};
const datosEvaluacion = {
  tipologia_datos: "Identificativos",
  titulares_afectados: 1200,
  sistemas_afectados_n: 1,
  probabilidad: "Medio",
  impacto: "Medio",
  nivel_asignado: "Medio",
  notificar_apdp: false,
  fundamento_notificacion: "Sin riesgo alto",
};

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { usuario_id: DPO },
    create: { usuario_id: DPO, correo_electronico: "usr-dpo-inc@rat.local", tipo_rol: "DPO", password_hash: "x" },
    update: {},
  });
});

afterAll(async () => {
  await db.historial_incidente.deleteMany();
  await db.evaluacion_incidente.deleteMany();
  await db.incidente_rat.deleteMany();
  await db.incidente_sys.deleteMany();
  await db.$disconnect();
});

describe("DPO sobre incidentes (API)", () => {
  it("consulta: lista y detalle sin 403", async () => {
    const dpo = await cookieDe(DPO);
    const lista = await call(listarRoute)(req("/api/v1/incidentes", dpo), sinCtx);
    expect(lista.status).toBe(200);
    expect(await lista.json()).toMatchObject({ total: 0 });
    expect((await call(listarRoute)(req("/api/v1/incidentes", ""), sinCtx)).status).toBe(401);
    expect((await call(detalleRoute)(req("/api/v1/incidentes/INC-999", dpo), ctx("INC-999"))).status).toBe(404);
  });

  it("gestiona: crea, cambia estado, evalúa, cierra y reabre", async () => {
    const dpo = await cookieDe(DPO);
    const creado = await call(crearRoute)(req("/api/v1/incidentes", dpo, "POST", datosIncidente), sinCtx);
    expect(creado.status).toBe(201);
    const id = (await creado.json()).incidente_sys_id as string;
    const url = `/api/v1/incidentes/${id}`;

    const enEval = await call(estadoRoute)(req(`${url}/estado`, dpo, "PATCH", { a: "EN_EVALUACION" }), ctx(id));
    expect(enEval.status).toBe(200);
    expect((await enEval.json()).estado).toBe("EN_EVALUACION");

    const eva = await call(evaluacionRoute)(req(`${url}/evaluacion`, dpo, "POST", datosEvaluacion), ctx(id));
    expect(eva.status).toBe(201);

    const cerrado = await call(estadoRoute)(req(`${url}/estado`, dpo, "PATCH", { a: "CERRADO", motivo: "Medidas aplicadas", verificado: true }), ctx(id));
    expect(cerrado.status).toBe(200);
    expect((await cerrado.json()).estado).toBe("CERRADO");

    const reabierto = await call(estadoRoute)(req(`${url}/estado`, dpo, "PATCH", { a: "EN_EVALUACION", motivo: "Nuevo hallazgo" }), ctx(id));
    expect(reabierto.status).toBe(200);

    const detalle = await (await call(detalleRoute)(req(url, dpo), ctx(id))).json();
    expect(detalle).toMatchObject({ estado: "EN_EVALUACION", severidad: "Medio", evaluaciones: [{ nivel_asignado: "Medio" }] });
  });
});
