import { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { listarAuditoria } from "./consulta";

// HU-34: consulta paginada y filtros contra rat_test. Filas con fecha fija para probar rangos.
const db = new PrismaClient();
const U1 = "AUD-U1";
const U2 = "AUD-U2";

const base = { page: 1, pageSize: 20 };

async function fila(usuarioId: string, accion: string, fecha: string, entidad: string | null = "usuario") {
  await db.auditoria.create({
    data: {
      auditoria_id: randomUUID(),
      usuario_id: usuarioId,
      accion,
      entidad,
      entidad_id: usuarioId,
      resultado: "EXITO",
      origen: "WEB",
      fecha_hora: new Date(fecha),
    },
  });
}

beforeAll(async () => {
  for (const [id, nombre] of [[U1, "Usuario Uno"], [U2, "Usuario Dos"]] as const) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: id },
      create: { usuario_id: id, correo_electronico: `${id.toLowerCase()}@rat.local`, tipo_rol: "SUPERADMIN", password_hash: "x", nombre },
      update: { nombre },
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await fila(U1, "INICIO_SESION", "2026-03-01T10:00:00.000Z");
  await fila(U1, "CREAR_USUARIO", "2026-03-02T10:00:00.000Z");
  await fila(U2, "CAMBIAR_ROL", "2026-03-03T10:00:00.000Z");
  await fila(U2, "CREAR RAT-1 (Borrador)", "2026-03-04T10:00:00.000Z", "rat");
});

afterAll(() => db.$disconnect());

describe("listarAuditoria (HU-34)", () => {
  it("devuelve total, página y tamaño, ordenado por fecha descendente", async () => {
    const r = await listarAuditoria(db, { ...base, pageSize: 2 });
    expect(r.total).toBe(4);
    expect(r.page).toBe(1);
    expect(r.pageSize).toBe(2);
    expect(r.items).toHaveLength(2);
    expect(r.items[0].fecha_hora).toBe("2026-03-04T10:00:00.000Z");
    expect(r.items[1].fecha_hora).toBe("2026-03-03T10:00:00.000Z");
  });

  it("pagina sin solapar filas", async () => {
    const p1 = await listarAuditoria(db, { ...base, pageSize: 3, page: 1 });
    const p2 = await listarAuditoria(db, { ...base, pageSize: 3, page: 2 });
    expect(p1.items).toHaveLength(3);
    expect(p2.items).toHaveLength(1);
    const ids = [...p1.items, ...p2.items].map((i) => i.auditoria_id);
    expect(new Set(ids).size).toBe(4);
  });

  it("incluye usuario_nombre y los campos de la vista; página fuera de rango da lista vacía", async () => {
    const r = await listarAuditoria(db, { ...base, usuario_id: U1 });
    expect(r.items[0]).toMatchObject({ usuario_id: U1, usuario_nombre: "Usuario Uno", resultado: "EXITO", origen: "WEB" });
    expect(Object.keys(r.items[0]).sort()).toEqual(
      ["accion", "auditoria_id", "entidad", "entidad_id", "fecha_hora", "origen", "resultado", "responsable_anterior", "responsable_nuevo", "usuario_id", "usuario_nombre"].sort(),
    );
    expect((await listarAuditoria(db, { ...base, page: 9 })).items).toEqual([]);
  });

  it("filtra por usuario, módulo (entidad) y prefijo de acción", async () => {
    expect((await listarAuditoria(db, { ...base, usuario_id: U2 })).total).toBe(2);
    expect((await listarAuditoria(db, { ...base, modulo: "rat" })).total).toBe(1);
    const porAccion = await listarAuditoria(db, { ...base, accion: "CREAR" });
    expect(porAccion.items.map((i) => i.accion).sort()).toEqual(["CREAR RAT-1 (Borrador)", "CREAR_USUARIO"].sort());
  });

  it("filtra por rango de fechas (desde y hasta inclusivos)", async () => {
    const r = await listarAuditoria(db, { ...base, desde: new Date("2026-03-02T10:00:00.000Z"), hasta: new Date("2026-03-03T10:00:00.000Z") });
    expect(r.total).toBe(2);
  });

  it("el filtro de acción no interpreta comodines ni SQL", async () => {
    const r = await listarAuditoria(db, { ...base, accion: "%" });
    expect(r.total).toBe(0);
    // "_" es literal: no debe casar con el espacio de "CREAR RAT-1 (Borrador)".
    const guion = await listarAuditoria(db, { ...base, accion: "CREAR_" });
    expect(guion.items.map((i) => i.accion)).toEqual(["CREAR_USUARIO"]);
  });

  it("limita pageSize a 100 y page mínimo 1 en el servicio", async () => {
    const r = await listarAuditoria(db, { page: 0, pageSize: 500 });
    expect(r.page).toBe(1);
    expect(r.pageSize).toBe(100);
  });
});
