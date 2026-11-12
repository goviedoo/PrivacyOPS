import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actualizarRat, cambiarEstado, confirmarBase, crearRat, listarRat, obtenerRat } from "./service";
import { ErrorDominio } from "./errors";

// Corre contra MySQL real (base rat_test, ver vitest.config.ts). Limpia sólo tablas RAT.
const db = new PrismaClient();
let uid = 0;
let cat = { finalidadId: 0, categoriaTitularId: 0, categoriaDatoMaxId: 0 };

const base = () => ({
  proceso: "Nómina",
  actividad: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  areaPropietaria: "RRHH",
  ...cat,
  origenDatos: "TITULAR",
  medioInformacion: "CLAUSULA_CONTRACTUAL",
});
const completo = () => ({
  ...base(),
  fundamentoLicitud: "Art. 13 c",
  plazoConservacionConfirmado: "5 años",
  canalDerechos: "correo",
  evidenciaLicitud: "contrato firmado",
  validadoPorCargo: "DPO",
  fechaUltimaRevision: "2026-10-01",
});

const LICITUD_PRUEBA = {
  formaObtencion: "Formulario web", evidenciaRef: "EV-001", contratoRef: "Contrato v1",
  interesInvocado: "Seguridad", ponderacionRef: "PND-1", resultadoPonderacion: "Favorable",
  normaRef: "Ley 21.719 art. 13", causalArt16: "Art. 16 b", consentiente: "Padres", verificacionEdadMetodo: "Documento",
};

// Confirma la base sugerida con la prueba que exige (la subtabla correspondiente).
async function confirmarBaseDePrueba(id: string) {
  const rat = await obtenerRat(db, id);
  return confirmarBase(db, id, { base: rat!.sugerenciaBase.candidatos[0], licitud: LICITUD_PRUEBA }, uid);
}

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
  const u = await db.usuario.upsert({
    where: { email: "test@rat.local" },
    create: { email: "test@rat.local", nombre: "Test", passwordHash: "x", rol: "ADMIN" },
    update: {},
  });
  uid = u.id;
  const f = await db.catalogoFinalidad.upsert({
    where: { nombre: "Test finalidad" },
    create: { nombre: "Test finalidad", baseSugerida: "b", admiteExcepcionSensible: false, plazoSugerido: "p" },
    update: {},
  });
  const t = await db.catalogoCategoriaTitular.upsert({
    where: { nombre: "Test titular" },
    create: { nombre: "Test titular", vulnerable: false },
    update: {},
  });
  const d = await db.catalogoCategoriaDato.upsert({
    where: { nombre: "Test dato" },
    create: { nombre: "Test dato", tipo: "PERSONAL" },
    update: {},
  });
  cat = { finalidadId: f.id, categoriaTitularId: t.id, categoriaDatoMaxId: d.id };
  // Finalidad de prueba: una base sugerida (CONTRATO_PRECONTRACTUAL) para que la sugerencia tenga candidato.
  await db.catalogoFinalidadBase.deleteMany({ where: { finalidadId: f.id } });
  await db.catalogoFinalidadBase.create({ data: { finalidadId: f.id, base: "CONTRATO_PRECONTRACTUAL", orden: 1 } });
});

beforeEach(async () => {
  await db.cambioEstado.deleteMany();
  await db.auditLog.deleteMany();
  await db.tercero.deleteMany();
  await db.rat.deleteMany();
});

afterAll(() => db.$disconnect());

describe("RAT (MySQL real)", () => {
  it("crear deja BORRADOR con id secuencial y AuditLog", async () => {
    const r1 = await crearRat(db, base(), uid);
    const r2 = await crearRat(db, base(), uid);
    expect(r1.id).toBe("RAT-001");
    expect(r2.id).toBe("RAT-002");
    expect(r1.estadoRegistro).toBe("BORRADOR");
    const logs = await db.auditLog.findMany({ where: { entidadId: "RAT-001" } });
    expect(logs.map((l) => l.accion)).toEqual(["CREAR"]);
  });

  it("crear sin campos obligatorios devuelve errores por campo", async () => {
    const e = await error(crearRat(db, { proceso: "" }, uid));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores?.proceso).toBe("Obligatorio");
    expect(e.errores?.finalidadId).toBe("Obligatorio");
  });

  it("EN_REVISION sin campos requeridos se rechaza y el estado no cambia", async () => {
    const r = await crearRat(db, base(), uid);
    const e = await error(cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid));
    expect(e.codigo).toBe("VALIDACION");
    expect(Object.keys(e.errores ?? {}).sort()).toEqual(["canalDerechos", "fundamentoLicitud", "plazoConservacionConfirmado"]);
    expect((await obtenerRat(db, r.id))?.estadoRegistro).toBe("BORRADOR");
  });

  it("flujo completo: cada transición deja CambioEstado y AuditLog con estado anterior y nuevo", async () => {
    const r = await crearRat(db, base(), uid);
    await actualizarRat(db, r.id, completo(), uid);
    await cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid);
    await confirmarBaseDePrueba(r.id);
    await cambiarEstado(db, r.id, { a: "APROBADO" }, uid);

    const cambios = await db.cambioEstado.findMany({ where: { ratId: r.id }, orderBy: { id: "asc" } });
    expect(cambios.map((c) => [c.de, c.a])).toEqual([
      ["BORRADOR", "EN_REVISION"],
      ["EN_REVISION", "APROBADO"],
    ]);
    const logs = await db.auditLog.findMany({ where: { entidadId: r.id, accion: "CAMBIAR_ESTADO" }, orderBy: { id: "asc" } });
    expect(logs.map((l) => [l.estadoAnterior, l.estadoNuevo])).toEqual([
      ["BORRADOR", "EN_REVISION"],
      ["EN_REVISION", "APROBADO"],
    ]);
    expect((await obtenerRat(db, r.id))?.estadoRevision).toBe("VIGENTE");
  });

  it("volver a BORRADOR y desactivar exigen motivo", async () => {
    const r = await crearRat(db, base(), uid);
    await actualizarRat(db, r.id, completo(), uid);
    await cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid);

    expect((await error(cambiarEstado(db, r.id, { a: "BORRADOR" }, uid))).codigo).toBe("MOTIVO_REQUERIDO");
    await confirmarBaseDePrueba(r.id);
    await cambiarEstado(db, r.id, { a: "APROBADO" }, uid);
    expect((await error(cambiarEstado(db, r.id, { a: "DESACTIVADO", motivo: "  " }, uid))).codigo).toBe("MOTIVO_REQUERIDO");
    expect((await obtenerRat(db, r.id))?.estadoRegistro).toBe("APROBADO");

    const baja = await cambiarEstado(db, r.id, { a: "DESACTIVADO", motivo: "Fin del servicio" }, uid);
    expect(baja.estadoRegistro).toBe("DESACTIVADO");
    expect(baja.motivoDesactivacion).toBe("Fin del servicio");
    expect(baja.desactivadoPorId).toBe(uid);
    expect(baja.desactivadoAt).not.toBeNull();
    const cambio = await db.cambioEstado.findFirst({ where: { ratId: r.id, a: "DESACTIVADO" } });
    expect(cambio?.motivo).toBe("Fin del servicio");
  });

  it("editar un APROBADO lo pasa a EN_REVISION con CambioEstado y AuditLog", async () => {
    const r = await crearRat(db, base(), uid);
    await actualizarRat(db, r.id, completo(), uid);
    await cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid);
    await confirmarBaseDePrueba(r.id);
    await cambiarEstado(db, r.id, { a: "APROBADO" }, uid);

    const editado = await actualizarRat(db, r.id, { proceso: "Nómina 2" }, uid);
    expect(editado.estadoRegistro).toBe("EN_REVISION");
    expect(editado.proceso).toBe("Nómina 2");
    const cambio = await db.cambioEstado.findFirst({ where: { ratId: r.id, de: "APROBADO" } });
    expect(cambio?.a).toBe("EN_REVISION");
    const log = await db.auditLog.findFirst({ where: { entidadId: r.id, accion: "EDITAR", estadoAnterior: "APROBADO" } });
    expect(log?.estadoNuevo).toBe("EN_REVISION");
  });

  it("un RAT desactivado no se edita", async () => {
    const r = await crearRat(db, base(), uid);
    await actualizarRat(db, r.id, completo(), uid);
    await cambiarEstado(db, r.id, { a: "EN_REVISION" }, uid);
    await confirmarBaseDePrueba(r.id);
    await cambiarEstado(db, r.id, { a: "APROBADO" }, uid);
    await cambiarEstado(db, r.id, { a: "DESACTIVADO", motivo: "baja" }, uid);
    expect((await error(actualizarRat(db, r.id, { proceso: "x" }, uid))).codigo).toBe("NO_EDITABLE");
  });

  it("listar filtra por estadoRegistro y estadoRevision", async () => {
    const r = await crearRat(db, base(), uid);
    await actualizarRat(db, r.id, completo(), uid);
    await actualizarRat(db, r.id, { fechaUltimaRevision: "2025-01-01" }, uid);
    await crearRat(db, base(), uid);

    expect((await listarRat(db)).length).toBe(2);
    expect((await listarRat(db, { estadoRegistro: "BORRADOR" })).length).toBe(2);
    const sinFecha = await listarRat(db, { estadoRevision: "SIN_FECHA" });
    expect(sinFecha.map((x) => x.id)).toEqual(["RAT-002"]);
    expect((await listarRat(db, { estadoRevision: "VIGENTE" })).length).toBe(0);
    expect((await listarRat(db, { estadoRevision: "VENCIDA" })).map((x) => x.id)).toEqual(["RAT-001"]);
  });

  it("rechaza un id de catálogo inexistente con VALIDACION (no 500 de FK)", async () => {
    await expect(crearRat(db, { ...base(), finalidadId: 999999 }, uid)).rejects.toMatchObject({
      codigo: "VALIDACION",
      errores: { finalidadId: "Selecciona una opción válida" },
    });
  });
});
