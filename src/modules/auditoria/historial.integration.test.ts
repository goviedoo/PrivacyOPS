import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { historialRat } from "./historial";

// Historial de cambios del RAT contra rat_test: filas nuevas (entidad/entidad_id) y antiguas (solo la acción).
const db = new PrismaClient();
const U = "HIST-U1";

async function fila(accion: string, fecha: string, extra: { entidad?: string | null; entidad_id?: string | null; valor_anterior?: string; valor_nuevo?: string } = {}) {
  await db.auditoria.create({
    data: { auditoria_id: randomUUID(), usuario_id: U, accion, resultado: "EXITO", origen: "WEB", fecha_hora: new Date(fecha), ...extra },
  });
}

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { usuario_id: U },
    create: { usuario_id: U, correo_electronico: "hist-u1@rat.local", tipo_rol: "SUPERADMIN", password_hash: "x", nombre: "Historial Uno" },
    update: { nombre: "Historial Uno" },
  });
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  // Antiguas (sin entidad): las formas que escribía el RAT.
  await fila("CREAR RAT-004 (Borrador)", "2026-01-01T10:00:00.000Z", { entidad: null });
  await fila("EDITAR RAT-004: proceso, sistemas", "2026-01-02T10:00:00.000Z", { entidad: null });
  await fila("IMPORT_RAT RAT-004", "2026-01-03T10:00:00.000Z", { entidad: null });
  await fila("CAMBIAR_ESTADO RAT-004: Borrador -> En revisión (sin validar)", "2026-01-04T10:00:00.000Z", { entidad: "rat" });
  // Nueva, con valores.
  await fila("EDITAR RAT-004: proceso", "2026-02-01T10:00:00.000Z", {
    entidad: "rat",
    entidad_id: "RAT-004",
    valor_anterior: JSON.stringify({ proceso: "A" }),
    valor_nuevo: JSON.stringify({ proceso: "B" }),
  });
  // Que no deben aparecer: otro RAT con prefijo parecido, otra entidad y otro código.
  await fila("EDITAR RAT-0040: proceso", "2026-02-02T10:00:00.000Z", { entidad: null });
  await fila("CREAR RAT-0040 (Borrador)", "2026-02-03T10:00:00.000Z", { entidad: "rat", entidad_id: "RAT-0040" });
  await fila("EDITAR RAT-004X: proceso", "2026-02-04T10:00:00.000Z", { entidad: null });
  await fila("CREAR RAT-004 (Borrador)", "2026-02-05T10:00:00.000Z", { entidad: "incidentes" });
  await fila("ESTADO RAT-004 RECIBIDA -> EN_PROCESO", "2026-02-06T10:00:00.000Z", { entidad: null });
});

afterAll(() => db.$disconnect());

describe("historialRat", () => {
  it("devuelve filas nuevas y antiguas del RAT, la más reciente primero, con usuario y valores", async () => {
    const r = await historialRat(db, "RAT-004");
    expect(r.map((e) => e.accion)).toEqual([
      "EDITAR RAT-004: proceso",
      "CAMBIAR_ESTADO RAT-004: Borrador -> En revisión (sin validar)",
      "IMPORT_RAT RAT-004",
      "EDITAR RAT-004: proceso, sistemas",
      "CREAR RAT-004 (Borrador)",
    ]);
    expect(r[0]).toMatchObject({ usuario_nombre: "Historial Uno", resultado: "EXITO", valor_anterior: '{"proceso":"A"}', valor_nuevo: '{"proceso":"B"}' });
    expect(r[4]).toMatchObject({ valor_anterior: null, valor_nuevo: null, fecha_hora: "2026-01-01T10:00:00.000Z" });
  });

  it("no confunde RAT-004 con RAT-0040 (ni al revés)", async () => {
    const r = await historialRat(db, "RAT-0040");
    expect(r.map((e) => e.accion)).toEqual(["CREAR RAT-0040 (Borrador)", "EDITAR RAT-0040: proceso"]);
  });

  it("respeta el límite y un ID sin filas da lista vacía", async () => {
    expect(await historialRat(db, "RAT-004", { limite: 2 })).toHaveLength(2);
    expect(await historialRat(db, "RAT-999")).toEqual([]);
  });

  it("los comodines de LIKE del ID se buscan literales", async () => {
    expect(await historialRat(db, "RAT-00%")).toEqual([]);
    expect(await historialRat(db, "RAT_004")).toEqual([]);
  });
});
