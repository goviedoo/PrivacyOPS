import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearSolicitudArco } from "../arco/service";
import { obtenerPanelKpis } from "../kpis/consultas";
import { crearRat } from "../rat/service";
import { obtenerDashboard } from "./indicadores";

// E: los conteos del dashboard se calculan en SQL; deben coincidir con las reglas de plazo (arco/plazo.ts).
const db = new PrismaClient();
const DIA = 24 * 60 * 60 * 1000;

beforeEach(async () => {
  // Las alertas también cuentan acciones de mitigación vencidas: otros tests (riesgos) las dejan al terminar.
  await db.accion_mitigacion.deleteMany();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  await db.titulares.create({ data: { titulares_id: "TIT-DASH", rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" } });
});

afterAll(async () => {
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.$disconnect();
});

async function solicitud(estado: string, limite: Date, tipo = "Acceso") {
  const { solicitud_arco_id } = await crearSolicitudArco(db, {
    rut: "12345678-5",
    nombre_completo: "Ana Pérez Soto",
    correo_titular: "ana@ejemplo.cl",
    soli_tipo: tipo,
    descripcion: "Solicito acceso a mis datos",
    politica_aceptada: true,
  });
  // El trigger de la BD exige justificativo para RESPONDIDA, CERRADA y RECHAZADA.
  const justificativo = ["RESPONDIDA", "CERRADA", "RECHAZADA"].includes(estado) ? "Motivo de prueba" : null;
  await db.solicitud_arco.update({ where: { solicitud_arco_id }, data: { estado_arco_id: estado, fecha_hora_limite: limite, justificativo } });
  return solicitud_arco_id;
}

describe("obtenerDashboard (HU-33, conteos en SQL)", () => {
  it("cuenta pendientes, vencidas y por vencer con las mismas reglas que plazoVencidoSolicitud", async () => {
    const ahora = new Date();
    const en = (d: number) => new Date(ahora.getTime() + d * DIA);
    await solicitud("RECIBIDA", en(-1), "Acceso"); // vencida y pendiente
    await solicitud("EN_PROCESO", en(2), "Rectificación"); // por vencer y pendiente
    await solicitud("RESPONDIDA", en(1), "Supresión"); // respondida: ya no corre plazo, no es por vencer
    await solicitud("RESPONDIDA", en(-3), "Portabilidad"); // respondida tras el límite: tampoco cuenta como vencida
    await solicitud("RECHAZADA", en(-2), "Oposición"); // rechazada sin cerrar: sigue corriendo plazo
    await solicitud("CERRADA", en(-1), "Oposición"); // cerrada: ni vencida ni por vencer
    await solicitud("RECIBIDA", en(10), "Bloqueo"); // lejana: solo pendiente

    const d = await obtenerDashboard(db, ahora);
    expect(d.arco).toEqual({ pendientes: 3, vencidas: 2, por_vencer: 1 });
    expect(d.alertas.map((a) => [a.tipo, a.titulo])).toEqual([
      ["ARCO_VENCIDA", "Solicitud ARCO de Oposición vencida"],
      ["ARCO_VENCIDA", "Solicitud ARCO de Acceso vencida"],
      ["ARCO_POR_VENCER", "Solicitud ARCO de Rectificación por vencer"],
    ]);
  });

  it("sin solicitudes: todo a cero", async () => {
    const d = await obtenerDashboard(db, new Date());
    expect(d.arco).toEqual({ pendientes: 0, vencidas: 0, por_vencer: 0 });
    expect(d.alertas).toEqual([]);
  });
});

describe("obtenerDashboard: día de Santiago para acciones y RAT (HU-20, HU-22)", () => {
  const USUARIO = "USR-DASH-TZ";
  const datosRat = {
    proceso: "Proceso", actividad_tratamiento: "Actividad TZ", descripcion: "Descripción", area_propietaria: "Área TZ",
    responsable_interno: "Responsable", cat_finalidad_id: "F01", finalidad_especifica: "Finalidad", cat_categoria_titular_id: "T02",
    categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
    sistemas: "Sistema", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
    fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
    medio_informacion: "Cláusula contractual", canal_derechos: "correo",
  };
  const dia = (s: string) => new Date(`${s}T00:00:00Z`);

  it("vence hoy a las 22:00 de Santiago: ni la acción ni el RAT cuentan como vencidos; a las 00:00 sí", async () => {
    await db.usuario_administrador.upsert({
      where: { usuario_id: USUARIO },
      create: { usuario_id: USUARIO, correo_electronico: "dash-tz@rat.local", tipo_rol: "AUDITOR", password_hash: "x" },
      update: {},
    });
    // Las tablas son compartidas con otros tests: se comparan diferencias contra una línea base tomada antes de insertar.
    const noche = new Date("2026-11-26T01:00:00Z"); // 25 nov, 22:00 en Santiago
    const medianoche = new Date("2026-11-26T03:00:00Z"); // 26 nov, 00:00 en Santiago
    const foto = async (ahora: Date) => {
      const d = await obtenerDashboard(db, ahora);
      return {
        acciones: d.riesgos.acciones_vencidas,
        porVencer: d.rat.por_vencer,
        urgentes: d.rat.por_vencer_urgentes,
        vencidos: d.rat.vencidos,
        kpi: (await obtenerPanelKpis(db, {}, { hoy: ahora })).acciones.vencidas,
        alerta: d.alertas.some((a) => a.tipo === "ACCION_VENCIDA" && a.referencia.startsWith("MIT-DASH-TZ")),
      };
    };
    const base1 = await foto(noche);
    const base2 = await foto(medianoche);
    const { tratamiento_id } = await crearRat(db, datosRat, USUARIO);
    try {
      // Revisado el 25 nov 2025: vence el 25 nov 2026. La acción también termina el 25 nov 2026.
      await db.tratamiento.update({ where: { tratamiento_id }, data: { estado_registro: "Validado", fecha_ultima_revision: dia("2025-11-25") } });
      await db.registro_evaluacion_riesgo.create({
        data: { reg_eva_riesgo_id: "EVA-DASH-TZ", tratamiento_id, usuario_id: USUARIO, nivel_sugerido: "Medio", nivel_asignado: "Medio" },
      });
      await db.accion_mitigacion.create({
        data: { accion_mitigacion_id: "MIT-DASH-TZ", reg_eva_riesgo_id: "EVA-DASH-TZ", tratamiento_id, descripcion: "Acción", responsable: "Resp",
          fecha_inicio: dia("2026-11-01"), fecha_termino: dia("2026-11-25"), estado: "PENDIENTE" },
      });

      const d1 = await foto(noche);
      expect(d1.acciones - base1.acciones).toBe(0);
      expect(d1.kpi - base1.kpi).toBe(0);
      expect(d1.alerta).toBe(false);
      expect([d1.porVencer - base1.porVencer, d1.urgentes - base1.urgentes, d1.vencidos - base1.vencidos]).toEqual([1, 1, 0]);

      const d2 = await foto(medianoche);
      expect(d2.acciones - base2.acciones).toBe(1);
      expect(d2.kpi - base2.kpi).toBe(1);
      expect([d2.porVencer - base2.porVencer, d2.vencidos - base2.vencidos]).toEqual([0, 1]);
    } finally {
      await db.tratamiento.delete({ where: { tratamiento_id } }); // en cascada: evaluación y acción
    }
  });
});
