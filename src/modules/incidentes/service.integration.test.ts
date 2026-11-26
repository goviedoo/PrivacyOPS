import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "@/lib/auth";
import { crearRat } from "../rat/service";
import { cambiarEstadoIncidente, crearIncidente, evaluarIncidente, listarIncidentes, obtenerIncidente } from "./service";
import { GET as listarRoute, POST as crearRoute } from "../../../app/api/v1/incidentes/route";
import { GET as detalleRoute } from "../../../app/api/v1/incidentes/[id]/route";
import { PATCH as estadoRoute } from "../../../app/api/v1/incidentes/[id]/estado/route";
import { POST as evaluacionRoute } from "../../../app/api/v1/incidentes/[id]/evaluacion/route";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";

// MySQL real (base de pruebas reconstruida por tests/global-setup.ts). Borra sus incidentes antes y después:
// incidente_rat no hace cascada y otros tests borran todos los RAT.
const db = new PrismaClient();
const AUDITOR = "USR-INC-AUD";
const OPERATIVO = "USR-INC-OPE";

const datosIncidente = (extra: Record<string, unknown> = {}) => ({
  tipo: "Acceso no autorizado",
  origen: "Externo",
  fecha_hora: "2026-06-05T12:32:00Z",
  descripcion: "Intentos de acceso a la BD",
  sistemas_afectados: "BD clientes",
  alcance: "1.200 titulares",
  punto_contacto: "seguridad@ejemplo.cl",
  consecuencias: "Posible fraude",
  medidas_inmediatas: "Bloqueo de cuenta",
  ...extra,
});
const datosEvaluacion = (extra: Record<string, unknown> = {}) => ({
  tipologia_datos: "Identificativos",
  titulares_afectados: 1200,
  sistemas_afectados_n: 1,
  probabilidad: "Medio",
  impacto: "Medio",
  nivel_asignado: "Medio",
  notificar_apdp: false,
  fundamento_notificacion: "Sin riesgo alto",
  ...extra,
});
const ratBase = {
  proceso: "Nómina", actividad_tratamiento: "Pago", descripcion: "d", area_propietaria: "RRHH", responsable_interno: "Jefe",
  cat_finalidad_id: "F01", finalidad_especifica: "Pagar", cat_categoria_titular_id: "T02", categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente", mecanismo_obtencion: "Contrato", operaciones: "Registro", sistemas: "Nómina",
  intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años", fundamento_plazo_eliminacion: "Ley",
  medidas_seguridad: "Rol", evidencia_seguridad: "Política", medio_informacion: "Cláusula contractual", canal_derechos: "correo",
};

async function limpiar() {
  await db.historial_incidente.deleteMany();
  await db.evaluacion_incidente.deleteMany();
  await db.incidente_rat.deleteMany();
  await db.incidente_sys.deleteMany();
}

async function codigoDe(p: Promise<unknown>) {
  try {
    await p;
  } catch (e) {
    return (e as { codigo?: string }).codigo;
  }
  return "sin error";
}

const cookieDe = async (u: string) => `${COOKIE}=${await crearToken({ usuarioId: u, version: 0 })}`;
const req = (url: string, cookie: string, method = "GET", body?: unknown) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", cookie },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
type Handler = (...args: unknown[]) => Promise<Response>;
const call = (h: unknown) => h as Handler;

beforeAll(async () => {
  for (const [id, rol] of [[AUDITOR, "AUDITOR"], [OPERATIVO, "OPERATIVO"]]) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: id },
      create: { usuario_id: id, correo_electronico: `${id.toLowerCase()}@rat.local`, tipo_rol: rol, password_hash: "x" },
      update: {},
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await limpiar();
  await db.tratamiento.deleteMany();
});

afterAll(async () => {
  await limpiar();
  await db.$disconnect();
});

describe("incidentes: servicio (MySQL real)", () => {
  it("crear: ID secuencial INC-NNN, estado Abierto, RAT vinculados, historial y auditoría", async () => {
    const rat = await crearRat(db, ratBase, AUDITOR);
    const a = await crearIncidente(db, datosIncidente({ rats: [rat.tratamiento_id, rat.tratamiento_id] }), AUDITOR);
    const b = await crearIncidente(db, datosIncidente(), AUDITOR);
    expect([a.incidente_sys_id, b.incidente_sys_id]).toEqual(["INC-001", "INC-002"]);
    expect(a.estado).toBe("ABIERTO");
    expect(a.severidad).toBeNull();
    const detalle = await obtenerIncidente(db, "INC-001");
    expect(detalle!.rats.map((r) => r.tratamiento_id)).toEqual([rat.tratamiento_id]);
    expect(detalle!.historial).toMatchObject([{ estado_anterior: null, estado_nuevo: "ABIERTO" }]);
    expect(await db.auditoria.count({ where: { entidad: "incidentes", entidad_id: "INC-001", accion: { startsWith: "CREAR_INCIDENTE" } } })).toBe(1);
  });

  it("crear valida campos obligatorios y que los RAT existan (nada se guarda)", async () => {
    expect(await codigoDe(crearIncidente(db, datosIncidente({ tipo: "" }), AUDITOR))).toBe("VALIDACION");
    expect(await codigoDe(crearIncidente(db, datosIncidente({ rats: ["RAT-999"] }), AUDITOR))).toBe("VALIDACION");
    expect(await db.incidente_sys.count()).toBe(0);
  });

  it("ciclo completo: iniciar evaluación, evaluar, reevaluar, cerrar y reabrir", async () => {
    const { incidente_sys_id: id } = await crearIncidente(db, datosIncidente(), AUDITOR);
    // No se evalúa estando Abierto.
    expect(await codigoDe(evaluarIncidente(db, id, datosEvaluacion(), AUDITOR))).toBe("TRANSICION_INVALIDA");
    await cambiarEstadoIncidente(db, id, { a: "EN_EVALUACION" }, AUDITOR);

    const eva = await evaluarIncidente(db, id, datosEvaluacion(), AUDITOR);
    expect(eva).toMatchObject({ eva_incidente_id: "EVI-001", nivel_propuesto: "Medio", nivel_asignado: "Medio", justificacion_ajuste: null });
    expect(await db.incidente_sys.findUnique({ where: { incidente_sys_id: id } })).toMatchObject({ estado: "EN_MITIGACION", severidad: "Medio" });

    // Nueva evaluación en mitigación con ajuste justificado: la severidad pasa a la de la última evaluación.
    expect(await codigoDe(evaluarIncidente(db, id, datosEvaluacion({ nivel_asignado: "Alto" }), AUDITOR))).toBe("VALIDACION");
    await evaluarIncidente(db, id, datosEvaluacion({ nivel_asignado: "Alto", justificacion_ajuste: "Datos de salud expuestos" }), AUDITOR);
    expect((await db.incidente_sys.findUnique({ where: { incidente_sys_id: id } }))!.severidad).toBe("Alto");

    // HU-27: el cierre exige resumen y verificación.
    expect(await codigoDe(cambiarEstadoIncidente(db, id, { a: "CERRADO", motivo: "", verificado: true }, AUDITOR))).toBe("MOTIVO_REQUERIDO");
    expect(await codigoDe(cambiarEstadoIncidente(db, id, { a: "CERRADO", motivo: "Medidas aplicadas" }, AUDITOR))).toBe("VALIDACION");
    const cerrado = await cambiarEstadoIncidente(db, id, { a: "CERRADO", motivo: "Medidas aplicadas", verificado: true }, AUDITOR);
    expect(cerrado).toMatchObject({ estado: "CERRADO", resumen_seguimiento: "Medidas aplicadas" });

    expect(await codigoDe(cambiarEstadoIncidente(db, id, { a: "EN_EVALUACION" }, AUDITOR))).toBe("MOTIVO_REQUERIDO");
    await cambiarEstadoIncidente(db, id, { a: "EN_EVALUACION", motivo: "Nuevo hallazgo" }, AUDITOR);

    const detalle = await obtenerIncidente(db, id);
    expect(detalle!.historial.map((h) => [h.estado_anterior, h.estado_nuevo, h.motivo])).toEqual([
      [null, "ABIERTO", null],
      ["ABIERTO", "EN_EVALUACION", null],
      ["EN_EVALUACION", "EN_MITIGACION", "Evaluación EVI-001"],
      ["EN_MITIGACION", "CERRADO", "Medidas aplicadas"],
      ["CERRADO", "EN_EVALUACION", "Nuevo hallazgo"],
    ]);
    expect(detalle!.evaluaciones.map((e) => e.eva_incidente_id)).toEqual(["EVI-002", "EVI-001"]);
    expect(await db.auditoria.count({ where: { entidad_id: id } })).toBe(6); // crear + 3 cambios de estado + 2 evaluaciones
  });

  it("la propuesta sube un nivel si un RAT vinculado Validado trata datos sensibles; muestra su nivel vigente", async () => {
    const rat = await crearRat(db, { ...ratBase, categoria_dato_max_id: "D10", gran_escala: "NO", usa_ia: "SI", referencia_eipd: "EIPD-7" }, AUDITOR);
    await db.tratamiento.update({ where: { tratamiento_id: rat.tratamiento_id }, data: { estado_registro: "Validado" } });
    await db.registro_evaluacion_riesgo.create({
      data: { reg_eva_riesgo_id: "REG-INC-1", tratamiento_id: rat.tratamiento_id, usuario_id: AUDITOR, nivel_asignado: "Alto" },
    });
    const { incidente_sys_id: id } = await crearIncidente(db, datosIncidente({ rats: [rat.tratamiento_id] }), AUDITOR);
    expect((await obtenerIncidente(db, id))!.rats[0]).toMatchObject({ sensible: true, usa_ia: "SI", referencia_eipd: "EIPD-7", nivel_riesgo: "Alto" });
    await cambiarEstadoIncidente(db, id, { a: "EN_EVALUACION" }, AUDITOR);
    // Medio × Medio = Medio; con RAT sensible Validado se propone Alto: asignar Medio exige justificación.
    expect(await codigoDe(evaluarIncidente(db, id, datosEvaluacion(), AUDITOR))).toBe("VALIDACION");
    const eva = await evaluarIncidente(db, id, datosEvaluacion({ nivel_asignado: "Alto", notificar_apdp: true }), AUDITOR);
    expect(eva).toMatchObject({ nivel_propuesto: "Alto", nivel_asignado: "Alto", notificar_apdp: true });
  });

  it("listado: filtros por estado, severidad, RAT, fecha y búsqueda por ID, tipo o sistema", async () => {
    const rat = await crearRat(db, ratBase, AUDITOR);
    await crearIncidente(db, datosIncidente({ rats: [rat.tratamiento_id] }), AUDITOR);
    await crearIncidente(db, datosIncidente({ tipo: "Robo de portátil", sistemas_afectados: "Portátil", fecha_hora: "2026-03-12T15:00:00Z" }), AUDITOR);
    const pag = { page: 1, pageSize: 20 };
    const ids = async (f: Parameters<typeof listarIncidentes>[1]) => (await listarIncidentes(db, f, pag)).items.map((i) => i.incidente_sys_id);
    expect(await ids({})).toEqual(["INC-001", "INC-002"]); // más reciente primero
    expect(await ids({ q: "portátil" })).toEqual(["INC-002"]);
    expect(await ids({ q: "INC-001" })).toEqual(["INC-001"]);
    expect(await ids({ rat: rat.tratamiento_id })).toEqual(["INC-001"]);
    expect(await ids({ desde: "2026-06-01" })).toEqual(["INC-001"]);
    expect(await ids({ hasta: "2026-03-12" })).toEqual(["INC-002"]);
    expect(await ids({ estado: "CERRADO" })).toEqual([]);
    expect(await ids({ severidad: "Alto" })).toEqual([]);
    expect((await listarIncidentes(db, {}, pag)).items[0].rats).toEqual([rat.tratamiento_id]);
    const p = await listarIncidentes(db, {}, { page: 9, pageSize: 1 });
    expect([p.page, p.paginas, p.items[0].incidente_sys_id]).toEqual([2, 2, "INC-002"]);
  });
});

describe("incidentes: API", () => {
  it("Operativo no accede (403); Auditor crea (201), consulta, cambia estado y evalúa", async () => {
    const ope = await cookieDe(OPERATIVO);
    expect((await call(listarRoute)(req("/api/v1/incidentes", ope), { params: Promise.resolve({}) })).status).toBe(403);
    expect((await call(crearRoute)(req("/api/v1/incidentes", ope, "POST", datosIncidente()), { params: Promise.resolve({}) })).status).toBe(403);

    const aud = await cookieDe(AUDITOR);
    const malo = await call(crearRoute)(req("/api/v1/incidentes", aud, "POST", datosIncidente({ descripcion: "" })), { params: Promise.resolve({}) });
    expect(malo.status).toBe(422);
    expect((await malo.json()).errors).toHaveProperty("descripcion");

    const creado = await call(crearRoute)(req("/api/v1/incidentes", aud, "POST", datosIncidente()), { params: Promise.resolve({}) });
    expect(creado.status).toBe(201);
    const id = (await creado.json()).incidente_sys_id as string;

    expect((await call(listarRoute)(req("/api/v1/incidentes?estado=X", aud), { params: Promise.resolve({}) })).status).toBe(422);
    const lista = await (await call(listarRoute)(req("/api/v1/incidentes?q=BD", aud), { params: Promise.resolve({}) })).json();
    expect(lista.total).toBe(1);

    const url = `/api/v1/incidentes/${id}`;
    expect((await call(evaluacionRoute)(req(`${url}/evaluacion`, aud, "POST", datosEvaluacion()), ctx(id))).status).toBe(409);
    expect((await call(estadoRoute)(req(`${url}/estado`, aud, "PATCH", { a: "CERRADO", motivo: "x", verificado: true }), ctx(id))).status).toBe(409);
    expect((await call(estadoRoute)(req(`${url}/estado`, aud, "PATCH", { a: "EN_EVALUACION" }), ctx(id))).status).toBe(200);
    expect((await call(evaluacionRoute)(req(`${url}/evaluacion`, aud, "POST", datosEvaluacion({ fundamento_notificacion: "" })), ctx(id))).status).toBe(422);
    expect((await call(evaluacionRoute)(req(`${url}/evaluacion`, aud, "POST", datosEvaluacion()), ctx(id))).status).toBe(201);
    const cierre = await call(estadoRoute)(req(`${url}/estado`, aud, "PATCH", { a: "CERRADO", motivo: " " }), ctx(id));
    expect(cierre.status).toBe(422);
    expect((await cierre.json()).errors).toHaveProperty("motivo");

    const detalle = await call(detalleRoute)(req(url, aud), ctx(id));
    expect(detalle.status).toBe(200);
    expect(await detalle.json()).toMatchObject({ estado: "EN_MITIGACION", severidad: "Medio", evaluaciones: [{ eva_incidente_id: "EVI-001" }] });
    expect((await call(detalleRoute)(req("/api/v1/incidentes/INC-999", aud), ctx("INC-999"))).status).toBe(404);
  });
});
