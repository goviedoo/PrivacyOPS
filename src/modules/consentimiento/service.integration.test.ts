import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { PrismaClient } from "@prisma/client";
import mysql from "mysql2/promise";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearRat } from "../rat/service";
import { ErrorDominio } from "../rat/errors";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { buscarConsentimientos, invitarTitular, listarConsentimientosRat, listarEvidenciasTermino, responderConsentimiento, revocarConsentimiento } from "./service";

// Contra MySQL real (rat_test). Limpia consentimientos, titulares y RAT; al final no deja filas que bloqueen
// el deleteMany de titulares o tratamiento de otros tests (las FK de consentimiento no tienen cascada).
const db = new PrismaClient();
const USUARIO = "USR-CONSENT";
const RUT = "12.345.678-5";
const CORREO = "maria@correo.cl";
const titular = { rut: RUT, nombre_completo: "María Paz González", correo_titular: "Maria@Correo.cl" };
const yo = { rut: RUT, correo: CORREO };

const ratBase = (finalidad: string) => ({
  proceso: "Marketing",
  actividad_tratamiento: "Envío de boletín",
  descripcion: "Boletín mensual",
  area_propietaria: "Área consentimiento",
  responsable_interno: "Responsable",
  cat_finalidad_id: finalidad,
  finalidad_especifica: "Enviar el boletín informativo mensual",
  cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente",
  mecanismo_obtencion: "Formulario",
  operaciones: "Registro",
  sistemas: "Sistema",
  intervienen_terceros: "No",
  transferencia_internacional: "No",
  plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal",
  medidas_seguridad: "Acceso por rol",
  evidencia_seguridad: "Política",
  medio_informacion: "Cláusula contractual",
  canal_derechos: "correo",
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

async function limpiar() {
  await db.consentimiento.deleteMany();
  await db.referencia_evidencia.deleteMany();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  await db.tratamiento.deleteMany();
}

// RAT de marketing (F09: sugiere CONSENTIMIENTO) con un dato personal y uno sensible.
async function ratConsentimiento() {
  const r = await crearRat(db, ratBase("F09"), USUARIO);
  await db.tratamiento_categoria_dato.createMany({
    data: [{ tratamiento_id: r.tratamiento_id, cat_categoria_dato_id: "D02" }, { tratamiento_id: r.tratamiento_id, cat_categoria_dato_id: "D10" }],
    skipDuplicates: true,
  });
  return r.tratamiento_id;
}

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: "consent@rat.local" },
    create: { usuario_id: USUARIO, correo_electronico: "consent@rat.local", tipo_rol: "DPO", password_hash: "x" },
    update: {},
  });
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await limpiar();
});

afterAll(async () => {
  await limpiar();
  await db.$disconnect();
});

describe("invitación (administrador)", () => {
  it("crea el titular y una solicitud pendiente con el término y su hash, y lo audita", async () => {
    const rat = await ratConsentimiento();
    const c = await invitarTitular(db, rat, titular, USUARIO);
    expect(c.estado).toBe("PENDIENTE");

    const fila = await db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: c.consentimiento_id } });
    expect(fila.termino_consentimiento).toContain("Enviar el boletín informativo mensual");
    expect(fila.termino_consentimiento).toContain("Datos de salud");
    expect(fila.hash_integridad).toHaveLength(64);
    const t = await db.titulares.findUniqueOrThrow({ where: { rut: "12345678-5" } });
    expect(t.correo_titular).toBe(CORREO);
    expect(await db.auditoria.count({ where: { accion: { startsWith: "INVITAR_CONSENTIMIENTO" } } })).toBe(1);
  });

  it("rechaza RAT sin base de consentimiento, RUT inválido, datos que no coinciden y duplicados", async () => {
    const otro = await crearRat(db, ratBase("F01"), USUARIO); // F01: base contractual
    expect((await error(invitarTitular(db, otro.tratamiento_id, titular, USUARIO))).codigo).toBe("CONFLICTO");

    const rat = await ratConsentimiento();
    expect((await error(invitarTitular(db, rat, { ...titular, rut: "12.345.678-9" }, USUARIO))).errores?.rut).toMatch(/dígito/);

    await invitarTitular(db, rat, titular, USUARIO);
    expect((await error(invitarTitular(db, rat, titular, USUARIO))).codigo).toBe("CONFLICTO");
    const distinto = await error(invitarTitular(db, rat, { ...titular, correo_titular: "otra@correo.cl" }, USUARIO));
    expect(distinto.errores?.rut).toMatch(/otro nombre o correo/);
  });

  it("tras un rechazo se puede volver a invitar (queda el historial)", async () => {
    const rat = await ratConsentimiento();
    const c = await invitarTitular(db, rat, titular, USUARIO);
    await responderConsentimiento(db, c.consentimiento_id, { ...yo, decision: "RECHAZAR" });
    await invitarTitular(db, rat, titular, USUARIO);
    expect((await listarConsentimientosRat(db, rat)).map((x) => x.estado).sort()).toEqual(["PENDIENTE", "RECHAZADO"]);
  });
});

describe("evidencia del término (art. 12)", () => {
  const otro = { rut: "11.111.111-1", nombre_completo: "Pedro Soto", correo_titular: "pedro@correo.cl" };
  const tercero = { rut: "22.222.222-2", nombre_completo: "Ana Rojas", correo_titular: "ana@correo.cl" };
  const evidencias = (rat: string) =>
    db.referencia_evidencia.findMany({ where: { tratamiento_id: rat }, orderBy: { fecha_registro: "asc" } });

  it("la primera invitación registra la evidencia del término; las siguientes con el mismo texto la reutilizan", async () => {
    const rat = await ratConsentimiento();
    const c1 = await invitarTitular(db, rat, titular, USUARIO);
    await invitarTitular(db, rat, otro, USUARIO);

    const [ev, ...resto] = await evidencias(rat);
    expect(resto).toHaveLength(0);
    const fila = await db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: c1.consentimiento_id } });
    expect(ev.evidencia_id).toBe(`EVI-${rat}-${fila.hash_integridad!.slice(0, 12)}`);
    expect(ev.evidencia_id.length).toBeLessThanOrEqual(30);
    expect(ev).toMatchObject({
      tipo_documento: "TERMINO_CONSENTIMIENTO",
      descripcion: fila.termino_consentimiento,
      hash_integridad: fila.hash_integridad,
      responsable: USUARIO,
      estado: "VIGENTE",
    });
    expect(await db.auditoria.count({ where: { accion: { startsWith: "REGISTRAR_EVIDENCIA" } } })).toBe(1);
  });

  it("si el RAT cambia, la nueva versión queda vigente y la anterior reemplazada; volver al texto anterior la reactiva", async () => {
    const rat = await ratConsentimiento();
    await invitarTitular(db, rat, titular, USUARIO);
    await db.tratamiento.update({ where: { tratamiento_id: rat }, data: { finalidad_especifica: "Enviar ofertas personalizadas" } });
    await invitarTitular(db, rat, otro, USUARIO);

    const [v1, v2] = await evidencias(rat);
    expect([v1.estado, v2.estado]).toEqual(["REEMPLAZADA", "VIGENTE"]);
    expect(v2.descripcion).toContain("Enviar ofertas personalizadas");

    await db.tratamiento.update({ where: { tratamiento_id: rat }, data: { finalidad_especifica: "Enviar el boletín informativo mensual" } });
    await invitarTitular(db, rat, tercero, USUARIO);
    const despues = await evidencias(rat);
    expect(despues).toHaveLength(2);
    expect(despues.find((e) => e.evidencia_id === v1.evidencia_id)?.estado).toBe("VIGENTE");
    expect(despues.find((e) => e.evidencia_id === v2.evidencia_id)?.estado).toBe("REEMPLAZADA");
  });

  it("una invitación rechazada por validación no deja evidencia", async () => {
    const rat = await ratConsentimiento();
    await error(invitarTitular(db, rat, { ...titular, rut: "12.345.678-9" }, USUARIO));
    expect(await evidencias(rat)).toHaveLength(0);
  });
});

describe("listarEvidenciasTermino (panel)", () => {
  const otro = { rut: "11.111.111-1", nombre_completo: "Pedro Soto", correo_titular: "pedro@correo.cl" };

  it("sin invitaciones ofrece el término actual sin registrar; luego cuenta por estado y detecta alteraciones", async () => {
    const rat = await ratConsentimiento();
    const vacio = await listarEvidenciasTermino(db, rat);
    expect(vacio?.actual.registrado).toBe(false);
    expect(vacio?.evidencias).toEqual([]);

    const c1 = await invitarTitular(db, rat, titular, USUARIO);
    await invitarTitular(db, rat, otro, USUARIO);
    await responderConsentimiento(db, c1.consentimiento_id, { ...yo, decision: "ACEPTAR" });
    const l = await listarEvidenciasTermino(db, rat);
    expect(l?.actual.registrado).toBe(true);
    expect(l?.evidencias).toHaveLength(1);
    expect(l?.evidencias[0]).toMatchObject({ id: l?.actual.id, alterada: false, conteo: { OTORGADO: 1, PENDIENTE: 1 } });
    expect((await listarConsentimientosRat(db, rat)).map((c) => c.versionTermino)).toEqual([l?.actual.id, l?.actual.id]);

    await db.referencia_evidencia.update({ where: { evidencia_id: l!.actual.id }, data: { descripcion: "texto cambiado" } });
    expect((await listarEvidenciasTermino(db, rat))?.evidencias[0].alterada).toBe(true);
  });
});

describe("db/06-evidencia-terminos.sql (relleno de consentimientos anteriores)", () => {
  const otro = { rut: "11.111.111-1", nombre_completo: "Pedro Soto", correo_titular: "pedro@correo.cl" };
  const aplicar = async () => {
    const conn = await mysql.createConnection({ uri: process.env.DATABASE_URL!, multipleStatements: true });
    try {
      await conn.query(readFileSync("db/06-evidencia-terminos.sql", "utf8"));
    } finally {
      await conn.end();
    }
  };
  const evidencias = (rat: string) => db.referencia_evidencia.findMany({ where: { tratamiento_id: rat }, orderBy: { fecha_registro: "asc" } });

  it("registra cada versión ya enviada; la más reciente queda VIGENTE; es repetible", async () => {
    const rat = await ratConsentimiento();
    const c1 = await invitarTitular(db, rat, titular, USUARIO);
    await db.tratamiento.update({ where: { tratamiento_id: rat }, data: { finalidad_especifica: "Enviar ofertas personalizadas" } });
    const c2 = await invitarTitular(db, rat, otro, USUARIO);
    await db.consentimiento.update({ where: { consentimiento_id: c1.consentimiento_id }, data: { fecha_solicitud: new Date("2026-01-01T10:00:00Z") } });
    await db.consentimiento.update({ where: { consentimiento_id: c2.consentimiento_id }, data: { fecha_solicitud: new Date("2026-02-01T10:00:00Z") } });
    await db.referencia_evidencia.deleteMany({ where: { tratamiento_id: rat } }); // como una BD anterior al paso 1

    await aplicar();
    await aplicar();
    const [v1, v2, ...resto] = await evidencias(rat);
    expect(resto).toHaveLength(0);
    const [f1, f2] = await Promise.all([c1, c2].map((c) => db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: c.consentimiento_id } })));
    expect(v1).toMatchObject({
      evidencia_id: `EVI-${rat}-${f1.hash_integridad!.slice(0, 12)}`, descripcion: f1.termino_consentimiento, hash_integridad: f1.hash_integridad,
      tipo_documento: "TERMINO_CONSENTIMIENTO", responsable: "migracion", estado: "REEMPLAZADA", fecha_registro: new Date("2026-01-01T10:00:00Z"),
    });
    expect(v2).toMatchObject({ evidencia_id: `EVI-${rat}-${f2.hash_integridad!.slice(0, 12)}`, estado: "VIGENTE" });
    // El panel las reconoce: el término actual ya tiene evidencia y no aparece "alterada".
    const l = await listarEvidenciasTermino(db, rat);
    expect(l?.actual.registrado).toBe(true);
    expect(l?.evidencias.map((e) => e.alterada)).toEqual([false]);
  });

  it("no cambia la evidencia VIGENTE que ya registró la aplicación", async () => {
    const rat = await ratConsentimiento();
    await invitarTitular(db, rat, titular, USUARIO);
    const [app] = await evidencias(rat);
    const viejo = "Texto antiguo del término";
    const huella = createHash("sha256").update(viejo, "utf8").digest("hex");
    const { titulares_id } = await db.titulares.findUniqueOrThrow({ where: { rut: "12345678-5" } });
    await db.consentimiento.create({
      data: { consentimiento_id: "CON-RELLENO", titulares_id, tratamiento_id: rat, estado: "RECHAZADO", termino_consentimiento: viejo,
        version_termino: huella.slice(0, 12), hash_integridad: huella, fecha_solicitud: new Date(Date.now() + 60_000) },
    });

    await aplicar();
    const todas = await evidencias(rat);
    expect(todas.map((e) => [e.evidencia_id, e.estado])).toEqual(expect.arrayContaining([
      [app.evidencia_id, "VIGENTE"],
      [`EVI-${rat}-${huella.slice(0, 12)}`, "REEMPLAZADA"],
    ]));
    expect(todas).toHaveLength(2);
  });
});

describe("titular (público)", () => {
  it("ve sus solicitudes con los datos del tratamiento y los sensibles marcados", async () => {
    const rat = await ratConsentimiento();
    await invitarTitular(db, rat, titular, USUARIO);
    const r = await buscarConsentimientos(db, { rut: "12345678-5", correo: "MARIA@correo.cl" });
    expect(r.nombre).toBe("María");
    expect(r.solicitudes).toHaveLength(1);
    expect(r.solicitudes[0].datos).toEqual([
      { nombre: "Identificación (nombre, RUT, firma)", sensible: false, tipo: "Personal" }, // dato más sensible del RAT
      { nombre: "Contacto (correo, teléfono, dirección)", sensible: false, tipo: "Personal" },
      { nombre: "Datos de salud", sensible: true, tipo: "Sensible" },
    ]);
  });

  it("como los RAT reales: sin tratamiento_categoria_dato usa el dato más sensible y el detalle en texto", async () => {
    // Directo en la BD: un dato sensible exige campos del RAT que aquí no importan (F09 + D10 sugiere consentimiento sensible).
    const { tratamiento_id: rat } = await crearRat(db, ratBase("F09"), USUARIO);
    await db.tratamiento.update({
      where: { tratamiento_id: rat },
      data: { categoria_dato_max_id: "D10", cat_base_licitud_id: "CONSENTIMIENTO_SENSIBLE", categorias_datos_detalle: "Nombre, RUT, declaración de salud" },
    });
    const { consentimiento_id: id } = await invitarTitular(db, rat, titular, USUARIO);

    const s = (await buscarConsentimientos(db, yo)).solicitudes[0];
    expect(s.datos).toEqual([{ nombre: "Datos de salud", sensible: true, tipo: "Sensible" }]);
    expect(s.datos_detalle).toBe("Nombre, RUT, declaración de salud");
    const fila = await db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: id } });
    expect(fila.termino_consentimiento).toContain("Datos de salud");
    expect(fila.termino_consentimiento).toContain("declaración de salud");
  });

  it("RUT desconocido, correo que no coincide y titular sin solicitudes dan el mismo error", async () => {
    const rat = await ratConsentimiento();
    await invitarTitular(db, rat, titular, USUARIO);
    await db.titulares.create({ data: { titulares_id: "TIT-SIN", rut: "11111111-1", nombre_completo: "Sin Solicitudes", correo_titular: "sin@correo.cl" } });
    const casos = [{ rut: "9.876.543-3", correo: CORREO }, { rut: RUT, correo: "otra@correo.cl" }, { rut: "11.111.111-1", correo: "sin@correo.cl" }];
    for (const caso of casos) {
      const e = await error(buscarConsentimientos(db, caso));
      expect(e.codigo).toBe("NO_VERIFICADO");
    }
  });

  it("acepta una sola vez, luego revoca con motivo; no puede revocar dos veces", async () => {
    const rat = await ratConsentimiento();
    const { consentimiento_id: id } = await invitarTitular(db, rat, titular, USUARIO);

    expect((await responderConsentimiento(db, id, { ...yo, decision: "ACEPTAR" })).estado).toBe("OTORGADO");
    expect((await error(responderConsentimiento(db, id, { ...yo, decision: "RECHAZAR" }))).codigo).toBe("CONFLICTO");

    await revocarConsentimiento(db, id, { ...yo, motivo: "  Ya no deseo recibirlo  " });
    const fila = await db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: id } });
    expect(fila.estado).toBe("REVOCADO");
    expect(fila.motivo_revocacion).toBe("Ya no deseo recibirlo");
    expect(fila.fecha_aceptado).not.toBeNull();
    expect(fila.fecha_revocacion).not.toBeNull();
    expect((await error(revocarConsentimiento(db, id, yo))).codigo).toBe("CONFLICTO");
  });

  it("no puede revocar algo pendiente ni responder la solicitud de otro titular", async () => {
    const rat = await ratConsentimiento();
    const { consentimiento_id: id } = await invitarTitular(db, rat, titular, USUARIO);
    expect((await error(revocarConsentimiento(db, id, yo))).codigo).toBe("CONFLICTO");

    await invitarTitular(db, rat, { rut: "9.876.543-3", nombre_completo: "Juan Ramírez", correo_titular: "juan@correo.cl" }, USUARIO);
    const ajena = await error(responderConsentimiento(db, id, { rut: "9.876.543-3", correo: "juan@correo.cl", decision: "ACEPTAR" }));
    expect(ajena.codigo).toBe("NO_VERIFICADO");
    expect((await db.consentimiento.findUniqueOrThrow({ where: { consentimiento_id: id } })).estado).toBe("PENDIENTE");
  });

  it("valida la decisión y el largo del motivo", async () => {
    const rat = await ratConsentimiento();
    const { consentimiento_id: id } = await invitarTitular(db, rat, titular, USUARIO);
    expect((await error(responderConsentimiento(db, id, { ...yo, decision: "QUIZAS" }))).errores?.decision).toBeDefined();
    await responderConsentimiento(db, id, { ...yo, decision: "ACEPTAR" });
    expect((await error(revocarConsentimiento(db, id, { ...yo, motivo: "x".repeat(501) }))).errores?.motivo).toBeDefined();
  });
});
