import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { crearRat } from "../src/modules/rat/service";
import { paginaDenegada, puede } from "../src/modules/usuarios/permisos";
import { GET as listarEvaluaciones, POST as crearEvaluacion } from "../app/api/v1/rat/[id]/evaluaciones/route";
import { GET as listarAcciones, POST as crearAccion } from "../app/api/v1/mitigacion/route";
import { PATCH as actualizarAccion } from "../app/api/v1/mitigacion/[id]/route";

// DPO (mismos permisos que SUPERADMIN, HU-05): consulta y gestiona el plan de mitigación y ve los reportes.
const db = new PrismaClient();
const DPO = "USR-DPO-MIT";
const CORREO_DPO = "usr-dpo-mit@rat.local";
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
  await db.usuario_administrador.upsert({
    where: { correo_electronico: CORREO_DPO },
    create: { usuario_id: DPO, correo_electronico: CORREO_DPO, tipo_rol: "DPO", password_hash: "x" },
    update: {},
  });
  ratId = (
    await crearRat(db, {
      proceso: "Marketing", actividad_tratamiento: "Campañas", descripcion: "Envío de boletines", area_propietaria: "Marketing",
      responsable_interno: "Jefe Marketing", cat_finalidad_id: "F01", finalidad_especifica: "Comunicar", cat_categoria_titular_id: "T02",
      categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
      sistemas: "CRM", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "1 año",
      fundamento_plazo_eliminacion: "Interno", medidas_seguridad: "Rol", evidencia_seguridad: "Política", medio_informacion: "Cláusula contractual",
      canal_derechos: "correo",
    }, DPO)
  ).tratamiento_id;
});

afterAll(async () => {
  await db.tratamiento.deleteMany(); // en cascada: evaluaciones, controles y acciones de mitigación
  await db.$disconnect();
});

describe("DPO: reportes y plan de mitigación", () => {
  it("ve la página de reportes y gestiona riesgos y RAT como el Superadministrador", async () => {
    const sesion = { usuarioId: DPO, rol: "DPO", nombre: "" };
    expect(await paginaDenegada(sesion, "reportes", "consultar")).toBe(false);
    for (const [modulo, accion] of [["reportes", "consultar"], ["reportes", "gestionar"], ["riesgos", "gestionar"], ["rat", "gestionar"]] as const) {
      expect(puede("DPO", modulo, accion)).toBe(true);
    }
  });

  it("consulta evaluaciones y el plan de mitigación (sin 403)", async () => {
    const dpo = await cookieDe(DPO);
    expect((await call(listarEvaluaciones)(req(`/api/v1/rat/${ratId}/evaluaciones`, "GET", dpo), ctx(ratId))).status).toBe(200);
    expect((await call(listarAcciones)(req(`/api/v1/mitigacion?rat=${ratId}`, "GET", dpo), sinCtx)).status).toBe(200);
  });

  it("gestiona evaluación, acciones de mitigación y su estado y responsable", async () => {
    const dpo = await cookieDe(DPO);
    const url = `/api/v1/rat/${ratId}/evaluaciones`;
    expect((await call(crearEvaluacion)(req(url, "POST", dpo, EVALUACION), ctx(ratId))).status).toBe(201);

    const sinFechas = await call(crearAccion)(req("/api/v1/mitigacion", "POST", dpo, { ...ACCION, fecha_termino: "2025-12-31", tratamiento_id: ratId }), sinCtx);
    expect(sinFechas.status).toBe(422);
    const accion = await call(crearAccion)(req("/api/v1/mitigacion", "POST", dpo, { ...ACCION, tratamiento_id: ratId }), sinCtx);
    expect(accion.status).toBe(201);
    const { accion_mitigacion_id: id } = await accion.json();

    const estado = await call(actualizarAccion)(req(`/api/v1/mitigacion/${id}`, "PATCH", dpo, { estado: "COMPLETADO" }), ctx(id));
    expect(estado.status).toBe(200);
    expect((await estado.json()).estado).toBe("COMPLETADO");
    const responsable = await call(actualizarAccion)(req(`/api/v1/mitigacion/${id}`, "PATCH", dpo, { responsable: "Seguridad" }), ctx(id));
    expect(responsable.status).toBe(200);
    expect((await responsable.json()).responsable).toBe("Seguridad");

    const plan = await (await call(listarAcciones)(req(`/api/v1/mitigacion?rat=${ratId}`, "GET", dpo), sinCtx)).json();
    expect(plan.map((a: { accion_mitigacion_id: string }) => a.accion_mitigacion_id)).toEqual([id]);
  });
});
