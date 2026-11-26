import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { crearRat } from "../src/modules/rat/service";
import { GET as listarEvaluaciones, POST as crearEvaluacion } from "../app/api/v1/rat/[id]/evaluaciones/route";
import { GET as listarAcciones, POST as crearAccion } from "../app/api/v1/mitigacion/route";
import { PATCH as actualizarAccion } from "../app/api/v1/mitigacion/[id]/route";

// HU-21 y HU-22: handlers contra la base de pruebas (reconstruida por global-setup.ts).
const db = new PrismaClient();
const AUDITOR = "USR-RIESGOS-API";
const OPERATIVO = "USR-RIESGOS-OPE";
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

const EVALUACION = { probabilidad: "Medio", impacto: "Alto", controles: [{ tipo: "ORGANIZACIONAL", descripcion: "Política" }] };
const ACCION = { descripcion: "Capacitar", responsable: "RRHH", fecha_inicio: "2026-01-01", fecha_termino: "2026-02-01" };

beforeAll(async () => {
  for (const [id, rol] of [[AUDITOR, "AUDITOR"], [OPERATIVO, "OPERATIVO"]]) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: `${id.toLowerCase()}@rat.local` },
      create: { usuario_id: id, correo_electronico: `${id.toLowerCase()}@rat.local`, tipo_rol: rol, password_hash: "x" },
      update: {},
    });
  }
  ratId = (
    await crearRat(db, {
      proceso: "Selección", actividad_tratamiento: "Reclutamiento", descripcion: "Postulaciones", area_propietaria: "RRHH",
      responsable_interno: "Jefe RRHH", cat_finalidad_id: "F01", finalidad_especifica: "Seleccionar", cat_categoria_titular_id: "T02",
      categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
      sistemas: "ATS", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "1 año",
      fundamento_plazo_eliminacion: "Interno", medidas_seguridad: "Rol", evidencia_seguridad: "Política", medio_informacion: "Cláusula contractual",
      canal_derechos: "correo",
    }, AUDITOR)
  ).tratamiento_id;
});

afterAll(() => db.$disconnect());

describe("API riesgos y mitigación", () => {
  it("401 sin sesión y 403 para Operativo", async () => {
    const url = `/api/v1/rat/${ratId}/evaluaciones`;
    expect((await call(listarEvaluaciones)(req(url, "GET", ""), ctx(ratId))).status).toBe(401);
    const ope = await cookieDe(OPERATIVO);
    expect((await call(crearEvaluacion)(req(url, "POST", ope, EVALUACION), ctx(ratId))).status).toBe(403);
    expect((await call(crearAccion)(req("/api/v1/mitigacion", "POST", ope, { ...ACCION, tratamiento_id: ratId }), sinCtx)).status).toBe(403);
    expect((await call(actualizarAccion)(req("/api/v1/mitigacion/MIT-x", "PATCH", ope, { estado: "EN_CURSO" }), ctx("MIT-x"))).status).toBe(403);
  });

  it("Auditor registra evaluación y gestiona una acción de mitigación", async () => {
    const aud = await cookieDe(AUDITOR);
    const url = `/api/v1/rat/${ratId}/evaluaciones`;
    expect((await call(crearEvaluacion)(req(url, "POST", aud, { ...EVALUACION, controles: [] }), ctx(ratId))).status).toBe(422);
    expect((await call(crearEvaluacion)(req("/api/v1/rat/RAT-999/evaluaciones", "POST", aud, EVALUACION), ctx("RAT-999"))).status).toBe(404);

    const creada = await call(crearEvaluacion)(req(url, "POST", aud, EVALUACION), ctx(ratId));
    expect(creada.status).toBe(201);
    expect(await creada.json()).toMatchObject({ nivel_sugerido: "Alto", nivel_asignado: "Alto" });
    const lista = await (await call(listarEvaluaciones)(req(url, "GET", aud), ctx(ratId))).json();
    expect(lista).toHaveLength(1);

    const sinFechas = await call(crearAccion)(req("/api/v1/mitigacion", "POST", aud, { ...ACCION, fecha_termino: "2025-12-31", tratamiento_id: ratId }), sinCtx);
    expect(sinFechas.status).toBe(422);
    const accion = await call(crearAccion)(req("/api/v1/mitigacion", "POST", aud, { ...ACCION, tratamiento_id: ratId }), sinCtx);
    expect(accion.status).toBe(201);
    const { accion_mitigacion_id: id } = await accion.json();

    const patch = await call(actualizarAccion)(req(`/api/v1/mitigacion/${id}`, "PATCH", aud, { estado: "COMPLETADO" }), ctx(id));
    expect(patch.status).toBe(200);
    expect((await patch.json()).estado).toBe("COMPLETADO");
    expect((await call(actualizarAccion)(req("/api/v1/mitigacion/MIT-no", "PATCH", aud, { estado: "EN_CURSO" }), ctx("MIT-no"))).status).toBe(404);

    expect((await call(listarAcciones)(req("/api/v1/mitigacion", "GET", aud), sinCtx)).status).toBe(422);
    const plan = await (await call(listarAcciones)(req(`/api/v1/mitigacion?rat=${ratId}`, "GET", aud), sinCtx)).json();
    expect(plan.map((a: { accion_mitigacion_id: string }) => a.accion_mitigacion_id)).toEqual([id]);
  });
});
