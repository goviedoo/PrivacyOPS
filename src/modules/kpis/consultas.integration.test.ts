import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { diaSantiagoUtc } from "../../lib/fecha";
import { crearRat } from "../rat/service";
import { obtenerPanelKpis } from "./consultas";

// HU-23 contra MySQL real: evaluación vigente (la más reciente), nº de controles y acciones de los RAT filtrados.
const db = new PrismaClient();
const USUARIO = "USR-KPIS";
const HOY = new Date();
// Días de calendario relativos al día de Santiago de HOY (la regla de vencimiento cuenta días de Santiago).
const HOY_DIA = diaSantiagoUtc(HOY);
const enDias = (d: number) => new Date(HOY_DIA.getTime() + d * 24 * 60 * 60 * 1000);

const datosRat = (area: string) => ({
  proceso: "Proceso", actividad_tratamiento: "Actividad KPI", descripcion: "Descripción", area_propietaria: area,
  responsable_interno: "Responsable", cat_finalidad_id: "F01", finalidad_especifica: "Finalidad", cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
  sistemas: "Sistema", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
  medio_informacion: "Cláusula contractual", canal_derechos: "correo",
});

async function rat(estado: string, area = "Área KPI") {
  const { tratamiento_id } = await crearRat(db, datosRat(area), USUARIO);
  await db.tratamiento.update({ where: { tratamiento_id }, data: { estado_registro: estado } });
  return tratamiento_id;
}

let n = 0;
async function evaluacion(tratamiento_id: string, inherente: string, residual: string, fecha: Date, controles = 0) {
  n += 1;
  const reg_eva_riesgo_id = `EVA-KPI-${n}`;
  await db.registro_evaluacion_riesgo.create({
    data: { reg_eva_riesgo_id, tratamiento_id, usuario_id: USUARIO, fecha_hora: fecha, nivel_sugerido: inherente, nivel_asignado: residual },
  });
  for (let i = 0; i < controles; i++) {
    await db.control_riesgo.create({ data: { reg_eva_riesgo_id, tipo: "Técnico", descripcion: "Cifrado" } });
  }
  return reg_eva_riesgo_id;
}

async function accionMit(reg_eva_riesgo_id: string, tratamiento_id: string, estado: string, termino: Date) {
  n += 1;
  await db.accion_mitigacion.create({
    data: { accion_mitigacion_id: `MIT-KPI-${n}`, reg_eva_riesgo_id, tratamiento_id, descripcion: "Acción", responsable: "Resp",
      fecha_inicio: enDias(-30), fecha_termino: termino, estado },
  });
}

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { usuario_id: USUARIO },
    create: { usuario_id: USUARIO, correo_electronico: "kpis@rat.local", tipo_rol: "AUDITOR", password_hash: "x" },
    update: {},
  });
});

beforeEach(async () => {
  await db.tratamiento.deleteMany(); // en cascada: evaluaciones, controles y acciones
});

afterAll(async () => {
  await db.tratamiento.deleteMany();
  await db.$disconnect();
});

describe("obtenerPanelKpis (HU-23)", () => {
  it("usa la evaluación más reciente, cuenta sus controles y solo los vigentes en el consolidado", async () => {
    const r1 = await rat("Validado");
    await evaluacion(r1, "Bajo", "Bajo", new Date("2026-01-01T00:00:00Z"), 1);
    const e1 = await evaluacion(r1, "Crítico", "Alto", new Date("2026-06-01T00:00:00Z"), 2);
    await accionMit(e1, r1, "PENDIENTE", enDias(-1)); // vencida
    await accionMit(e1, r1, "EN_CURSO", enDias(5));
    await accionMit(e1, r1, "COMPLETADO", enDias(-10));
    const r2 = await rat("Borrador");
    await evaluacion(r2, "Medio", "Medio", new Date("2026-06-01T00:00:00Z"));

    const p = await obtenerPanelKpis(db, {}, { hoy: HOY });
    expect(p.total).toBe(2);
    expect(p.vigentes).toBe(1);
    expect(p.consolidado.map((r) => [r.tratamiento_id, r.inherente, r.residual, r.controles])).toEqual([[r1, "Crítico", "Alto", 2]]);
    expect(p.altos_criticos).toBe(1);
    expect(p.residual_promedio).toBe("Alto");
    expect(p.acciones.pendientes).toBe(2);
    expect(p.acciones.vencidas).toBe(1);
    expect(p.completitud_promedio).not.toBeNull();
  });

  it("filtra por área y nivel residual; las acciones siguen a sus RAT", async () => {
    const r1 = await rat("Validado", "Área A");
    const e1 = await evaluacion(r1, "Alto", "Alto", new Date());
    await accionMit(e1, r1, "PENDIENTE", enDias(-1));
    const r2 = await rat("Validado", "Área B");
    await evaluacion(r2, "Bajo", "Bajo", new Date());
    const areaB = (await db.tratamiento.findUniqueOrThrow({ where: { tratamiento_id: r2 } })).area_propietaria_id;

    const porArea = await obtenerPanelKpis(db, { area: areaB }, { hoy: HOY });
    expect(porArea.consolidado.map((r) => r.tratamiento_id)).toEqual([r2]);
    expect(porArea.acciones.pendientes).toBe(0);

    const porNivel = await obtenerPanelKpis(db, { riesgo: "Alto" }, { hoy: HOY });
    expect(porNivel.consolidado.map((r) => r.tratamiento_id)).toEqual([r1]);
    expect(porNivel.acciones.vencidas).toBe(1);
  });
});
