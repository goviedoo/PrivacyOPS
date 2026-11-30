import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { crearRat } from "../rat/service";
import { ErrorDominio } from "../rat/errors";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { buscarConsentimientos, invitarTitular, listarConsentimientosRat, responderConsentimiento, revocarConsentimiento } from "./service";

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
