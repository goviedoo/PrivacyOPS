import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { crearRat } from "../src/modules/rat/service";
import { GET as dashboardRoute } from "../app/api/v1/dashboard/route";
import { GET as listarEvaluaciones, POST as crearEvaluacion } from "../app/api/v1/rat/[id]/evaluaciones/route";
import { GET as listarAcciones, POST as crearAccion } from "../app/api/v1/mitigacion/route";

// DPO (matriz: mismos permisos que SUPERADMIN): evaluación de riesgo, plan de mitigación y dashboard por HTTP.
const db = new PrismaClient();
const DPO = "USR-DPO-RSK";
const SA = "USR-DPO-RSK-SA";
let ratId = "";

type Handler = (...args: unknown[]) => Promise<Response>;
const call = (h: unknown) => h as Handler;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const sinCtx = { params: Promise.resolve({}) };
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const req = (url: string, method: string, cookie: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const dashboard = dashboardRoute as unknown as (req: Request) => Promise<Response>;
const pedidoDashboard = (cookie?: string) => new Request("http://localhost/api/v1/dashboard", { headers: cookie ? { cookie } : {} });

const EVALUACION = { probabilidad: "Medio", impacto: "Alto", controles: [{ tipo: "ORGANIZACIONAL", descripcion: "Política" }] };
const ACCION = { descripcion: "Capacitar", responsable: "RRHH", fecha_inicio: "2026-01-01", fecha_termino: "2026-02-01" };

beforeAll(async () => {
  for (const [usuario_id, tipo_rol, correo] of [
    [DPO, "DPO", "dpo-rsk@rat.local"],
    [SA, "SUPERADMIN", "dpo-rsk-sa@rat.local"],
  ] as const) {
    await db.usuario_administrador.upsert({
      where: { usuario_id },
      create: { usuario_id, correo_electronico: correo, tipo_rol, password_hash: "x", activo: true, version_sesion: 0 },
      update: { tipo_rol, activo: true, version_sesion: 0 },
    });
  }
  ratId = (
    await crearRat(db, {
      proceso: "Compras", actividad_tratamiento: "Proveedores", descripcion: "Datos de contacto de proveedores", area_propietaria: "Compras",
      responsable_interno: "Jefe Compras", cat_finalidad_id: "F01", finalidad_especifica: "Gestionar proveedores", cat_categoria_titular_id: "T02",
      categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
      sistemas: "ERP", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
      fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
      medio_informacion: "Cláusula contractual", canal_derechos: "correo",
    }, DPO)
  ).tratamiento_id;
});

afterAll(async () => {
  await db.tratamiento.deleteMany(); // en cascada: evaluaciones, controles y acciones de mitigación
  await db.$disconnect();
});

describe("DPO: evaluación de riesgo y mitigación (HU-21, HU-22)", () => {
  it("401 sin sesión", async () => {
    const url = `/api/v1/rat/${ratId}/evaluaciones`;
    expect((await call(listarEvaluaciones)(req(url, "GET", ""), ctx(ratId))).status).toBe(401);
  });

  it("consulta y gestiona la evaluación de riesgo de un RAT", async () => {
    const dpo = await cookieDe(DPO);
    const url = `/api/v1/rat/${ratId}/evaluaciones`;
    const creada = await call(crearEvaluacion)(req(url, "POST", dpo, EVALUACION), ctx(ratId));
    expect(creada.status).toBe(201);
    expect(await creada.json()).toMatchObject({ nivel_sugerido: "Alto", nivel_asignado: "Alto" });

    const lista = await call(listarEvaluaciones)(req(url, "GET", dpo), ctx(ratId));
    expect(lista.status).toBe(200);
    expect(await lista.json()).toHaveLength(1);
  });

  it("gestiona acciones de mitigación y consulta el plan", async () => {
    const dpo = await cookieDe(DPO);
    const alta = await call(crearAccion)(req("/api/v1/mitigacion", "POST", dpo, { ...ACCION, tratamiento_id: ratId }), sinCtx);
    expect(alta.status).toBe(201);
    const { accion_mitigacion_id: id } = await alta.json();

    const plan = await call(listarAcciones)(req(`/api/v1/mitigacion?rat=${ratId}`, "GET", dpo), sinCtx);
    expect(plan.status).toBe(200);
    expect((await plan.json()).map((a: { accion_mitigacion_id: string }) => a.accion_mitigacion_id)).toContain(id);
  });
});

describe("DPO: dashboard (HU-33)", () => {
  it("ve exactamente lo mismo que SUPERADMIN, con indicadores RAT reales", async () => {
    const bodyDpo = await (await dashboard(pedidoDashboard(await cookieDe(DPO)))).json();
    const bodySa = await (await dashboard(pedidoDashboard(await cookieDe(SA)))).json();
    expect(bodyDpo).toEqual(bodySa);
    expect(bodyDpo.rat.total).toBe(await db.tratamiento.count());
    expect(bodyDpo.rat.total).toBeGreaterThan(0);
  });
});
