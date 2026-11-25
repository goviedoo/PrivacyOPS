import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { buscarSolicitudesArco } from "./consultas";
import { crearSolicitudArco } from "./service";

// Orden por plazo de la bandeja ARCO+, contra MySQL (rat_test).
const db = new PrismaClient();
const DIA = 24 * 60 * 60 * 1000;

const limpiar = async () => {
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
};

beforeEach(async () => {
  await limpiar();
  await db.titulares.deleteMany();
  await db.titulares.create({ data: { titulares_id: "TIT-PLAZO", rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" } });
});

afterAll(async () => {
  await limpiar();
  await db.$disconnect();
});

async function solicitud(estado: string, limite: Date | null) {
  const { solicitud_arco_id } = await crearSolicitudArco(db, {
    rut: "12345678-5",
    nombre_completo: "Ana Pérez Soto",
    correo_titular: "ana@ejemplo.cl",
    soli_tipo: "Acceso",
    descripcion: "Solicito acceso a mis datos",
    politica_aceptada: true,
  });
  // El trigger de la BD exige justificativo para RESPONDIDA, CERRADA y RECHAZADA.
  const justificativo = ["RESPONDIDA", "CERRADA", "RECHAZADA"].includes(estado) ? "Motivo de prueba" : null;
  await db.solicitud_arco.update({ where: { solicitud_arco_id }, data: { estado_arco_id: estado, fecha_hora_limite: limite, justificativo } });
  return solicitud_arco_id;
}

describe("bandeja ARCO+ ordenada por plazo", () => {
  it("pendientes por fecha límite, después por cerrar y al final las cerradas, también entre páginas", async () => {
    const ahora = new Date();
    const en = (d: number) => new Date(ahora.getTime() + d * DIA);
    const cerrada = await solicitud("CERRADA", en(-50));
    const respondida = await solicitud("RESPONDIDA", en(-30));
    const sinLimite = await solicitud("RECIBIDA", null);
    const lejana = await solicitud("RECIBIDA", en(20));
    const vencida = await solicitud("EN_PROCESO", en(-4));

    const ids: string[] = [];
    for (const page of [1, 2, 3]) {
      const r = await buscarSolicitudesArco(db, { orden: "plazo_asc", page, pageSize: 2 }, ahora, [7, 3, 1]);
      expect(r.total).toBe(5);
      ids.push(...r.items.map((i) => i.solicitud_arco_id));
    }
    expect(ids).toEqual([vencida, lejana, sinLimite, respondida, cerrada]);
  });

  it("respeta los filtros", async () => {
    const ahora = new Date();
    await solicitud("CERRADA", ahora);
    const abierta = await solicitud("RECIBIDA", new Date(ahora.getTime() + DIA));
    const r = await buscarSolicitudesArco(db, { orden: "plazo_asc", estado: "RECIBIDA", page: 1, pageSize: 20 }, ahora, [7, 3, 1]);
    expect(r.items.map((i) => i.solicitud_arco_id)).toEqual([abierta]);
  });
});
