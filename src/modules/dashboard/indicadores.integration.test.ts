import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { crearSolicitudArco } from "../arco/service";
import { obtenerDashboard } from "./indicadores";

// E: los conteos del dashboard se calculan en SQL; deben coincidir con las reglas de plazo (arco/plazo.ts).
const db = new PrismaClient();
const DIA = 24 * 60 * 60 * 1000;

beforeEach(async () => {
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
