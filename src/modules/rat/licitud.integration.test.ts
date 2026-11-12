import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ErrorDominio } from "./errors";
import { actualizarRat, cambiarEstado, confirmarBase, crearRat, obtenerRat, reabrirBase } from "./service";

// Corre contra MySQL real con los triggers de licitud instalados (globalSetup).
const db = new PrismaClient();
let uid = 0;
let titular = 0;
let dato = 0;
let finA = 0; // bases: [CONTRATO_PRECONTRACTUAL]
let finB = 0; // bases: [CONTRATO_PRECONTRACTUAL, OBLIGACION_LEGAL]
let finP = 0; // bases: [PENDIENTE_INFORMAR]
let finC = 0; // bases: [CONSENTIMIENTO]

const LICITUD = {
  formaObtencion: "Formulario web", evidenciaRef: "EV-001", contratoRef: "Contrato v1",
  interesInvocado: "x", ponderacionRef: "x", resultadoPonderacion: "x",
  normaRef: "Ley 21.719 art. 13", causalArt16: "x", consentiente: "Padres", verificacionEdadMetodo: "x",
};

async function finalidad(nombre: string, bases: { base: string; orden: number }[]) {
  const f = await db.catalogoFinalidad.upsert({
    where: { nombre },
    create: { nombre, baseSugerida: "b", admiteExcepcionSensible: false, plazoSugerido: "p" },
    update: {},
  });
  await db.catalogoFinalidadBase.deleteMany({ where: { finalidadId: f.id } });
  await db.catalogoFinalidadBase.createMany({ data: bases.map((b) => ({ finalidadId: f.id, base: b.base as never, orden: b.orden })) });
  return f.id;
}

const datos = (finalidadId: number) => ({
  proceso: "Nómina", actividad: "Pago", descripcion: "Liquidación", areaPropietaria: "RRHH",
  finalidadId, categoriaTitularId: titular, categoriaDatoMaxId: dato,
  origenDatos: "TITULAR", medioInformacion: "CLAUSULA_CONTRACTUAL",
});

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
  uid = (await db.usuario.upsert({
    where: { email: "test@rat.local" },
    create: { email: "test@rat.local", nombre: "Test", passwordHash: "x", rol: "ADMIN" },
    update: {},
  })).id;
  titular = (await db.catalogoCategoriaTitular.upsert({
    where: { nombre: "Test titular" }, create: { nombre: "Test titular", vulnerable: false }, update: {},
  })).id;
  dato = (await db.catalogoCategoriaDato.upsert({
    where: { nombre: "Test dato" }, create: { nombre: "Test dato", tipo: "PERSONAL" }, update: {},
  })).id;
  finA = await finalidad("Licitud test A", [{ base: "CONTRATO_PRECONTRACTUAL", orden: 1 }]);
  finB = await finalidad("Licitud test B", [{ base: "CONTRATO_PRECONTRACTUAL", orden: 1 }, { base: "OBLIGACION_LEGAL", orden: 2 }]);
  finP = await finalidad("Licitud test P", [{ base: "PENDIENTE_INFORMAR", orden: 1 }]);
  finC = await finalidad("Licitud test C", [{ base: "CONSENTIMIENTO", orden: 1 }]);
});

beforeEach(async () => {
  await db.cambioEstado.deleteMany();
  await db.auditLog.deleteMany();
  await db.rat.deleteMany(); // las subtablas caen en cascada
});

afterAll(() => db.$disconnect());

describe("sugerencia al crear y editar", () => {
  it("crear asigna la primera base sugerida y deja SUGERIDO", async () => {
    const r = await crearRat(db, datos(finA), uid);
    expect(r.baseLicitudConfirmada).toBe("CONTRATO_PRECONTRACTUAL");
    expect(r.estadoBaseLicitud).toBe("SUGERIDO");
  });

  it("ignora una base enviada desde el cliente: solo la asigna el sistema o confirmarBase", async () => {
    const r = await crearRat(db, { ...datos(finA), baseLicitudConfirmada: "CONSENTIMIENTO", estadoBaseLicitud: "REVISADO" }, uid);
    expect(r.baseLicitudConfirmada).toBe("CONTRATO_PRECONTRACTUAL");
    expect(r.estadoBaseLicitud).toBe("SUGERIDO");
  });

  it("si está SUGERIDO, cambiar la finalidad recalcula la base", async () => {
    const r = await crearRat(db, datos(finA), uid);
    const editado = await actualizarRat(db, r.id, { finalidadId: finC }, uid);
    expect(editado.baseLicitudConfirmada).toBe("CONSENTIMIENTO");
  });

  it("si está REVISADO, cambiar la finalidad no toca la base y avisa que la sugerencia cambió", async () => {
    const r = await crearRat(db, datos(finA), uid);
    await confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: LICITUD }, uid);
    await actualizarRat(db, r.id, { finalidadId: finC }, uid);
    const rat = await obtenerRat(db, r.id);
    expect(rat?.baseLicitudConfirmada).toBe("CONTRATO_PRECONTRACTUAL");
    expect(rat?.sugerenciaBase.candidatos).toEqual(["CONSENTIMIENTO"]);
    expect(rat?.sugerenciaBase.cambio).toBe(true);
  });
});

describe("confirmarBase", () => {
  it("rechaza una base pendiente", async () => {
    const r = await crearRat(db, datos(finP), uid);
    const e = await error(confirmarBase(db, r.id, { base: "PENDIENTE_INFORMAR", licitud: LICITUD }, uid));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores?.baseLicitudConfirmada).toMatch(/pendiente/i);
  });

  it("rechaza una base que no corresponde a la finalidad y al titular", async () => {
    const r = await crearRat(db, datos(finA), uid);
    const e = await error(confirmarBase(db, r.id, { base: "CONSENTIMIENTO", licitud: LICITUD }, uid));
    expect(e.errores?.baseLicitudConfirmada).toMatch(/no corresponde/);
  });

  it("exige los campos de la subtabla de la base", async () => {
    const r = await crearRat(db, datos(finA), uid);
    const e = await error(confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: {} }, uid));
    expect(e.errores).toEqual({ contratoRef: "Obligatorio" });
  });

  it("confirma: REVISADO con usuario y fecha, y crea la subtabla de la base", async () => {
    const r = await crearRat(db, datos(finA), uid);
    const c = await confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: LICITUD }, uid);
    expect(c.estadoBaseLicitud).toBe("REVISADO");
    expect(c.baseRevisadaPor).toBe("Test");
    expect(c.baseRevisadaAt).toBeInstanceOf(Date);
    const sub = await db.licitudContrato.findUnique({ where: { ratId: r.id } });
    expect(sub?.contratoRef).toBe("Contrato v1");
    const log = await db.auditLog.findFirst({ where: { entidadId: r.id, accion: "CONFIRMAR_BASE" } });
    expect(log).not.toBeNull();
  });

  it("R2: al confirmar otra base se reemplaza la subtabla; nunca quedan dos", async () => {
    const r = await crearRat(db, datos(finB), uid);
    await confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: LICITUD }, uid);
    await confirmarBase(db, r.id, { base: "OBLIGACION_LEGAL", licitud: { normaRef: "Código Tributario art. 17" } }, uid);
    expect(await db.licitudContrato.findUnique({ where: { ratId: r.id } })).toBeNull();
    expect((await db.licitudFuenteLegal.findUnique({ where: { ratId: r.id } }))?.normaRef).toBe("Código Tributario art. 17");
  });

  it("APROBADO exige base confirmada", async () => {
    const r = await crearRat(db, { ...datos(finA), fundamentoLicitud: "Art. 13 c", plazoConservacionConfirmado: "5 años", canalDerechos: "correo", evidenciaLicitud: "contrato", validadoPorCargo: "DPO", fechaUltimaRevision: "2026-10-01" }, uid);
    await cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid);
    const e = await error(cambiarEstado(db, r.id, { a: "APROBADO" }, uid));
    expect(e.errores?.baseLicitudConfirmada).toMatch(/Confirma/);
  });
});

describe("reabrirBase", () => {
  it("vuelve a SUGERIDO, borra la subtabla y recalcula la sugerencia", async () => {
    const r = await crearRat(db, datos(finA), uid);
    await confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: LICITUD }, uid);
    const reabierto = await reabrirBase(db, r.id, uid);
    expect(reabierto.estadoBaseLicitud).toBe("SUGERIDO");
    expect(reabierto.baseRevisadaPor).toBeNull();
    expect(reabierto.baseLicitudConfirmada).toBe("CONTRATO_PRECONTRACTUAL");
    expect(await db.licitudContrato.findUnique({ where: { ratId: r.id } })).toBeNull();
  });
});

describe("triggers de la BD (sin pasar por el servicio)", () => {
  it("no permite marcar REVISADO sin subtabla de la base", async () => {
    const r = await crearRat(db, datos(finA), uid);
    await expect(
      db.$executeRaw`UPDATE Rat SET estadoBaseLicitud = 'REVISADO', baseRevisadaPor = 'x', baseRevisadaAt = NOW() WHERE id = ${r.id}`,
    ).rejects.toThrow(/R2|subtabla/);
  });

  it("no permite REVISADO con base pendiente", async () => {
    const r = await crearRat(db, datos(finP), uid);
    await expect(
      db.$executeRaw`UPDATE Rat SET estadoBaseLicitud = 'REVISADO', baseRevisadaPor = 'x', baseRevisadaAt = NOW() WHERE id = ${r.id}`,
    ).rejects.toThrow(/pendiente/i);
  });

  it("no permite REVISADO sin usuario y fecha", async () => {
    const r = await crearRat(db, datos(finA), uid);
    await db.licitudContrato.create({ data: { ratId: r.id, contratoRef: "c" } });
    await expect(
      db.$executeRaw`UPDATE Rat SET estadoBaseLicitud = 'REVISADO' WHERE id = ${r.id}`,
    ).rejects.toThrow(/usuario y fecha/);
  });

  it("no permite dos subtablas de licitud para el mismo RAT", async () => {
    const r = await crearRat(db, datos(finA), uid);
    await confirmarBase(db, r.id, { base: "CONTRATO_PRECONTRACTUAL", licitud: LICITUD }, uid);
    await expect(db.licitudNna.create({ data: { ratId: r.id, consentiente: "x", verificacionEdadMetodo: "y" } })).resolves.toBeTruthy();
    await expect(
      db.$executeRaw`UPDATE Rat SET baseRevisadaAt = NOW() WHERE id = ${r.id}`,
    ).rejects.toThrow(/R2/);
  });
});
