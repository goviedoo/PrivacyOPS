import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { paginaDenegada } from "../src/modules/usuarios/permisos";
import { GET as listarRats, POST as crearRatApi } from "../app/api/v1/rat/route";
import { GET as obtenerRatApi, PUT as actualizarRatApi } from "../app/api/v1/rat/[id]/route";
import { PATCH as cambiarEstadoApi } from "../app/api/v1/rat/[id]/estado/route";
import { POST as confirmarBaseApi, DELETE as reabrirBaseApi } from "../app/api/v1/rat/[id]/base-licitud/route";
import { GET as listarEvaluaciones, POST as crearEvaluacion } from "../app/api/v1/rat/[id]/evaluaciones/route";

// Rol DPO: mismos permisos que SUPERADMIN sobre RAT (matriz.ts). Handlers contra la base de pruebas (global-setup.ts).
const db = new PrismaClient();
const DPO = "USR-DPO-RAT";
const OPERATIVO = "USR-DPO-RAT-OPE";

type Handler = (...args: unknown[]) => Promise<Response>;
const call = (h: unknown) => h as Handler;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const req = (url: string, method: string, cookie: string, body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(cookie && { cookie }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

const RAT = {
  proceso: "Selección", actividad_tratamiento: "Reclutamiento DPO", descripcion: "Postulaciones", area_propietaria: "RRHH",
  responsable_interno: "Jefe RRHH", cat_finalidad_id: "F01", finalidad_especifica: "Seleccionar", cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
  sistemas: "ATS", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "1 año",
  fundamento_plazo_eliminacion: "Interno", medidas_seguridad: "Rol", evidencia_seguridad: "Política", medio_informacion: "Cláusula contractual",
  canal_derechos: "correo",
};
const EVALUACION = { probabilidad: "Medio", impacto: "Alto", controles: [{ tipo: "ORGANIZACIONAL", descripcion: "Política" }] };

let dpoCookie = "";
let operativoCookie = "";

beforeAll(async () => {
  for (const [id, rol] of [[DPO, "DPO"], [OPERATIVO, "OPERATIVO"]]) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: `${id.toLowerCase()}@rat.local` },
      create: { usuario_id: id, correo_electronico: `${id.toLowerCase()}@rat.local`, tipo_rol: rol, password_hash: "x" },
      update: {},
    });
  }
  dpoCookie = await cookieDe(DPO);
  operativoCookie = await cookieDe(OPERATIVO);
});

afterAll(async () => {
  await db.tratamiento.deleteMany(); // en cascada: evaluaciones, licitud y acciones de mitigación
  await db.$disconnect();
});

describe("DPO sobre el módulo RAT (paridad con SUPERADMIN)", () => {
  it("la página de bandeja y la de alta/ficha no le deniegan el acceso; el Operativo sí", async () => {
    const dpo = { usuarioId: DPO, rol: "DPO", nombre: "" };
    const operativo = { usuarioId: OPERATIVO, rol: "OPERATIVO", nombre: "" };
    expect(await paginaDenegada(dpo, "rat", "consultar")).toBe(false);
    expect(await paginaDenegada(dpo, "rat", "gestionar")).toBe(false);
    expect(await paginaDenegada(operativo, "rat", "consultar")).toBe(true);
  });

  it("crea, lista, consulta y edita RAT", async () => {
    const creado = await call(crearRatApi)(req("/api/v1/rat", "POST", dpoCookie, RAT), ctx(""));
    expect(creado.status).toBe(201);
    const { tratamiento_id: id } = await creado.json();

    const lista = await call(listarRats)(req("/api/v1/rat", "GET", dpoCookie), ctx(""));
    expect(lista.status).toBe(200);
    expect((await lista.json()).map((r: { tratamiento_id: string }) => r.tratamiento_id)).toContain(id);

    const ficha = await call(obtenerRatApi)(req(`/api/v1/rat/${id}`, "GET", dpoCookie), ctx(id));
    expect(ficha.status).toBe(200);
    expect((await ficha.json()).tratamiento_id).toBe(id);

    const editado = await call(actualizarRatApi)(req(`/api/v1/rat/${id}`, "PUT", dpoCookie, { observaciones: "Revisión DPO" }), ctx(id));
    expect(editado.status).toBe(200);
    expect((await editado.json()).observaciones).toBe("Revisión DPO");
  });

  it("confirma y reabre la base de licitud, registra evaluaciones y cambia de estado", async () => {
    const { tratamiento_id: id } = await (await call(crearRatApi)(req("/api/v1/rat", "POST", dpoCookie, RAT), ctx(""))).json();

    const base = await call(confirmarBaseApi)(req(`/api/v1/rat/${id}/base-licitud`, "POST", dpoCookie, { base: "OBLIGACION_LEGAL", licitud: { norma_ref: "Código del Trabajo art. 42" } }), ctx(id));
    expect(base.status).toBe(200);
    expect((await base.json()).estado_base_licitud).toBe("revisado");
    const reabre = await call(reabrirBaseApi)(req(`/api/v1/rat/${id}/base-licitud`, "DELETE", dpoCookie), ctx(id));
    expect(reabre.status).toBe(200);
    expect((await reabre.json()).estado_base_licitud).toBe("sugerido");

    const evaluacion = await call(crearEvaluacion)(req(`/api/v1/rat/${id}/evaluaciones`, "POST", dpoCookie, EVALUACION), ctx(id));
    expect(evaluacion.status).toBe(201);
    const historico = await call(listarEvaluaciones)(req(`/api/v1/rat/${id}/evaluaciones`, "GET", dpoCookie), ctx(id));
    expect(historico.status).toBe(200);
    expect(await historico.json()).toHaveLength(1);

    const completado = { fundamento_licitud: "Contrato", evidencia_licitud: "Contrato firmado", validado_por_cargo: "DPO", fecha_ultima_revision: "2026-10-01" };
    expect((await call(actualizarRatApi)(req(`/api/v1/rat/${id}`, "PUT", dpoCookie, completado), ctx(id))).status).toBe(200);
    const enRevision = await call(cambiarEstadoApi)(req(`/api/v1/rat/${id}/estado`, "PATCH", dpoCookie, { a: "En revisión (sin validar)" }), ctx(id));
    expect(enRevision.status).toBe(200);
    expect((await enRevision.json()).estado_registro).toBe("En revisión (sin validar)");
    expect((await call(confirmarBaseApi)(req(`/api/v1/rat/${id}/base-licitud`, "POST", dpoCookie, { base: "OBLIGACION_LEGAL", licitud: { norma_ref: "Código del Trabajo art. 42" } }), ctx(id))).status).toBe(200);
    const validado = await call(cambiarEstadoApi)(req(`/api/v1/rat/${id}/estado`, "PATCH", dpoCookie, { a: "Validado" }), ctx(id));
    expect(validado.status).toBe(200);
    expect((await validado.json()).estado_registro).toBe("Validado");
    const baja = await call(cambiarEstadoApi)(req(`/api/v1/rat/${id}/estado`, "PATCH", dpoCookie, { a: "Dado de baja", motivo: "Fin del tratamiento" }), ctx(id));
    expect(baja.status).toBe(200);
    expect((await baja.json()).estado_registro).toBe("Dado de baja");
  });

  it("el Operativo sigue sin acceso a RAT", async () => {
    expect((await call(listarRats)(req("/api/v1/rat", "GET", operativoCookie), ctx(""))).status).toBe(403);
  });
});
