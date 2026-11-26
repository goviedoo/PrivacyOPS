import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearRat } from "../rat/service";
import { ErrorDominio } from "../rat/errors";
import { actualizarAccion, crearAccion, listarAcciones, listarEvaluaciones, registrarEvaluacion } from "./service";

// MySQL real (base de pruebas reconstruida por tests/global-setup.ts). Cada test usa un RAT nuevo; la auditoría
// se consulta por entidad_id (ids aleatorios), sin vaciarla.
const db = new PrismaClient();
const USUARIO = "USR-RIESGOS";
let ratId = "";

const RAT = {
  proceso: "Nómina", actividad_tratamiento: "Pago mensual", descripcion: "Liquidación", area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH", cat_finalidad_id: "F01", finalidad_especifica: "Pagar remuneraciones",
  cat_categoria_titular_id: "T02", categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Contrato",
  operaciones: "Registro", sistemas: "Nómina", intervienen_terceros: "No", transferencia_internacional: "No",
  plazo_conservacion: "5 años", fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol",
  evidencia_seguridad: "Política v2", medio_informacion: "Cláusula contractual", canal_derechos: "correo",
};
const EVALUACION = {
  probabilidad: "Alto",
  impacto: "Alto",
  controles: [{ tipo: "TECNICO", descripcion: "Cifrado" }, { tipo: "CONTRACTUAL", descripcion: "DPA con proveedor" }],
  eipd_referencia: "EIPD-2026-01",
};
const ACCION = { descripcion: "Cifrar respaldos", responsable: "TI", fecha_inicio: "2026-11-01", fecha_termino: "2026-12-01" };
const auditoriaDe = (entidadId: string) => db.auditoria.findMany({ where: { entidad_id: entidadId }, orderBy: { fecha_hora: "asc" } });

async function error(p: Promise<unknown>): Promise<ErrorDominio> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorDominio) return e;
    throw e;
  }
  throw new Error("se esperaba ErrorDominio");
}

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: "riesgos@rat.local" },
    create: { usuario_id: USUARIO, correo_electronico: "riesgos@rat.local", tipo_rol: "AUDITOR", password_hash: "x" },
    update: {},
  });
});

beforeEach(async () => {
  ratId = (await crearRat(db, RAT, USUARIO)).tratamiento_id;
});

afterAll(() => db.$disconnect());

describe("evaluación de riesgo (HU-21)", () => {
  it("calcula inherente y residual, guarda controles y audita la creación", async () => {
    const e = await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    expect(e.reg_eva_riesgo_id).toMatch(/^EVR-/);
    expect(e.nivel_sugerido).toBe("Crítico");
    expect(e.nivel_asignado).toBe("Alto"); // 2 tipos de control: baja un nivel
    expect(e.control_riesgo).toHaveLength(2);
    expect(e.eipd_referencia).toBe("EIPD-2026-01");
    const [a] = await auditoriaDe(e.reg_eva_riesgo_id);
    expect(a.accion).toBe(`CREAR_EVALUACION_RIESGO ${ratId}`);
    expect(a.valor_anterior).toBeNull();
    expect(JSON.parse(a.valor_nuevo!)).toMatchObject({ inherente: "Crítico", residual: "Alto", controles: 2 });
  });

  it("una nueva evaluación queda como vigente, conserva el histórico y audita la modificación con el valor anterior", async () => {
    const primera = await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    const segunda = await registrarEvaluacion(db, ratId, { ...EVALUACION, probabilidad: "Bajo", controles: [{ tipo: "TECNICO", descripcion: "MFA" }] }, USUARIO);
    expect(segunda.nivel_sugerido).toBe("Medio");
    expect(segunda.nivel_asignado).toBe("Medio"); // un solo tipo: igual al inherente
    const historico = await listarEvaluaciones(db, ratId);
    expect(historico.map((e) => e.reg_eva_riesgo_id)).toEqual([segunda.reg_eva_riesgo_id, primera.reg_eva_riesgo_id]);
    const [a] = await auditoriaDe(segunda.reg_eva_riesgo_id);
    expect(a.accion).toBe(`MODIFICAR_EVALUACION_RIESGO ${ratId}`);
    expect(JSON.parse(a.valor_anterior!)).toMatchObject({ residual: "Alto" });
  });

  it("rechaza datos inválidos (422) y RAT inexistente (404)", async () => {
    expect((await error(registrarEvaluacion(db, ratId, { ...EVALUACION, controles: [] }, USUARIO))).errores).toHaveProperty("controles");
    expect((await error(registrarEvaluacion(db, "RAT-999", EVALUACION, USUARIO))).codigo).toBe("NO_ENCONTRADO");
  });
});

describe("plan de mitigación (HU-22)", () => {
  it("exige una evaluación previa y asocia la acción a la vigente", async () => {
    expect((await error(crearAccion(db, ratId, ACCION, USUARIO))).errores).toHaveProperty("tratamiento_id");
    await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    const vigente = await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    const a = await crearAccion(db, ratId, ACCION, USUARIO);
    expect(a.accion_mitigacion_id).toMatch(/^MIT-/);
    expect(a.reg_eva_riesgo_id).toBe(vigente.reg_eva_riesgo_id);
    expect(a.estado).toBe("PENDIENTE");
    expect(a.fecha_termino.toISOString().slice(0, 10)).toBe("2026-12-01");
    expect(await listarAcciones(db, ratId)).toHaveLength(1);
    expect((await auditoriaDe(a.accion_mitigacion_id))[0].accion).toBe(`CREAR_ACCION_MITIGACION ${ratId}`);
  });

  it("valida fechas y obligatorios", async () => {
    await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    const e = await error(crearAccion(db, ratId, { ...ACCION, responsable: "", fecha_termino: "2026-10-01" }, USUARIO));
    expect(Object.keys(e.errores!).sort()).toEqual(["fecha_termino", "responsable"]);
  });

  it("audita cambios de estado y de responsable con anterior/nuevo", async () => {
    await registrarEvaluacion(db, ratId, EVALUACION, USUARIO);
    const a = await crearAccion(db, ratId, ACCION, USUARIO);
    const r = await actualizarAccion(db, a.accion_mitigacion_id, { estado: "EN_CURSO", responsable: "Seguridad" }, USUARIO);
    expect(r).toMatchObject({ estado: "EN_CURSO", responsable: "Seguridad" });
    // Mismo milisegundo e id no ordenable: se compara sin depender del orden.
    const audit = (await auditoriaDe(a.accion_mitigacion_id)).filter((x) => x.accion.startsWith("CAMBIAR_"));
    expect(audit.map((x) => [x.accion.split(" ")[0], x.valor_anterior, x.valor_nuevo]).sort()).toEqual([
      ["CAMBIAR_ESTADO_ACCION_MITIGACION", "PENDIENTE", "EN_CURSO"],
      ["CAMBIAR_RESPONSABLE_ACCION_MITIGACION", "TI", "Seguridad"],
    ]);
    // Sin cambio real no se audita.
    await actualizarAccion(db, a.accion_mitigacion_id, { estado: "EN_CURSO" }, USUARIO);
    expect(await auditoriaDe(a.accion_mitigacion_id)).toHaveLength(3);
  });

  it("rechaza estado inválido, cuerpo vacío y acción inexistente", async () => {
    expect((await error(actualizarAccion(db, "MIT-x", { estado: "CERRADO" }, USUARIO))).errores).toHaveProperty("estado");
    expect((await error(actualizarAccion(db, "MIT-x", {}, USUARIO))).codigo).toBe("VALIDACION");
    expect((await error(actualizarAccion(db, "MIT-x", { estado: "COMPLETADO" }, USUARIO))).codigo).toBe("NO_ENCONTRADO");
  });
});
