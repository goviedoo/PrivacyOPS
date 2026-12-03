import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actualizarRat, confirmarBase, crearRat, obtenerRat, reabrirBase } from "./service";
import { ErrorDominio } from "./errors";
import { ESTADO } from "./dominios";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";

// Base de licitud contra MySQL real. Reglas: §1 (sugerencia y confirmación), R2 (una subtabla por base revisada).
const db = new PrismaClient();
const USUARIO = "USR-TEST";

const base = (finalidad = "F01", titular = "T02", dato = "D01") => ({
  proceso: "Proceso",
  actividad_tratamiento: "Actividad",
  descripcion: "Descripción",
  area_propietaria: "Área licitud",
  responsable_interno: "Responsable",
  cat_finalidad_id: finalidad,
  finalidad_especifica: "Finalidad específica",
  cat_categoria_titular_id: titular,
  categoria_dato_max_id: dato,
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

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: "test@rat.local" },
    create: { usuario_id: USUARIO, correo_electronico: "test@rat.local", tipo_rol: "OPERATIVO", password_hash: "x" },
    update: {},
  });
});

// Orden por claves foráneas: la subtabla apunta a la evidencia y la evidencia al RAT.
async function limpiar() {
  await db.licitud_consentimiento.deleteMany();
  await db.referencia_evidencia.deleteMany();
  await db.tratamiento.deleteMany();
}

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await limpiar();
});

afterAll(async () => {
  await limpiar();
  await db.$disconnect();
});

describe("base de licitud", () => {
  it("la sugerencia es la primera base de la finalidad y no cambia con la confirmación", async () => {
    const r = await crearRat(db, base(), USUARIO);
    expect(r.cat_base_licitud_id).toBe("CONTRATO_PRECONTRACTUAL");
    const confirmada = await confirmarBase(db, r.tratamiento_id, { base: "OBLIGACION_LEGAL", licitud: { norma_ref: "Código del Trabajo art. 42" } }, USUARIO);
    expect(confirmada.cat_base_licitud_id).toBe("OBLIGACION_LEGAL");
    expect(confirmada.estado_base_licitud).toBe("revisado");
    expect(confirmada.base_revisada_por).toBe("test@rat.local");
  });

  it("confirmar una base exige la prueba de su subtabla", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(confirmarBase(db, r.tratamiento_id, { base: "CONTRATO_PRECONTRACTUAL", licitud: {} }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toEqual({ contrato_ref: "Obligatorio" });
  });

  it("confirmar una base que no corresponde a la finalidad se rechaza", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(confirmarBase(db, r.tratamiento_id, { base: "INTERES_LEGITIMO", licitud: { interes_invocado: "x", ponderacion_ref: "x", resultado_ponderacion: "x" } }, USUARIO));
    expect(e.errores?.cat_base_licitud_id).toMatch(/no corresponde/);
  });

  it("consentimiento con TERMINO_VIGENTE registra la evidencia del término actual y la enlaza (art. 12)", async () => {
    const r = await crearRat(db, base("F09"), USUARIO); // F09 Marketing: sugiere CONSENTIMIENTO
    const ok = await confirmarBase(db, r.tratamiento_id, { base: "CONSENTIMIENTO", licitud: { forma_obtencion: "Web", registro_evidencia_ref: "TERMINO_VIGENTE" } }, USUARIO);
    expect(ok.estado_base_licitud).toBe("revisado");

    const sub = await db.licitud_consentimiento.findUniqueOrThrow({ where: { tratamiento_id: r.tratamiento_id } });
    const ev = await db.referencia_evidencia.findUniqueOrThrow({ where: { evidencia_id: sub.registro_evidencia_ref! } });
    expect(ev).toMatchObject({ tratamiento_id: r.tratamiento_id, tipo_documento: "TERMINO_CONSENTIMIENTO", estado: "VIGENTE" });
    expect(ev.descripcion).toContain("Finalidad específica");
    expect(await db.auditoria.count({ where: { accion: { startsWith: "REGISTRAR_EVIDENCIA" } } })).toBe(1);
  });

  it("consentimiento solo acepta el término vigente del mismo RAT; reabrir la base conserva la evidencia", async () => {
    const r = await crearRat(db, base("F09"), USUARIO);
    const otro = await crearRat(db, base("F09"), USUARIO);
    const confirmar = (ref: string) =>
      confirmarBase(db, r.tratamiento_id, { base: "CONSENTIMIENTO", licitud: { forma_obtencion: "Web", registro_evidencia_ref: ref } }, USUARIO);
    const motivo = async (ref: string) => (await error(confirmar(ref))).errores?.registro_evidencia_ref;

    await db.referencia_evidencia.createMany({
      data: [
        { evidencia_id: "EV-OTRO", tratamiento_id: otro.tratamiento_id, tipo_documento: "TERMINO_CONSENTIMIENTO", estado: "VIGENTE" },
        { evidencia_id: "EV-SUELTA", descripcion: "Sin RAT" },
        { evidencia_id: "EV-DOC", tratamiento_id: r.tratamiento_id, tipo_documento: "CONTRATO", estado: "VIGENTE" },
        { evidencia_id: "EV-VIEJA", tratamiento_id: r.tratamiento_id, tipo_documento: "TERMINO_CONSENTIMIENTO", estado: "REEMPLAZADA" },
      ],
    });
    expect(await motivo("EV-NO")).toMatch(/No existe/);
    expect(await motivo("EV-OTRO")).toMatch(/otro RAT/);
    expect(await motivo("EV-SUELTA")).toMatch(/otro RAT/);
    expect(await motivo("EV-DOC")).toMatch(/no es un término/);
    expect(await motivo("EV-VIEJA")).toMatch(/reemplazada/);
    expect(await db.licitud_consentimiento.count()).toBe(0);

    const primera = await confirmar("TERMINO_VIGENTE");
    const { registro_evidencia_ref } = await db.licitud_consentimiento.findUniqueOrThrow({ where: { tratamiento_id: primera.tratamiento_id } });
    await reabrirBase(db, r.tratamiento_id, USUARIO);
    expect(await db.referencia_evidencia.findUnique({ where: { evidencia_id: registro_evidencia_ref! } })).not.toBeNull();

    const segunda = await confirmar(registro_evidencia_ref!);
    expect(segunda.estado_base_licitud).toBe("revisado");
  });

  it("solo queda una subtabla: confirmar otra base borra la anterior", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await confirmarBase(db, r.tratamiento_id, { base: "CONTRATO_PRECONTRACTUAL", licitud: { contrato_ref: "Contrato" } }, USUARIO);
    await confirmarBase(db, r.tratamiento_id, { base: "OBLIGACION_LEGAL", licitud: { norma_ref: "Ley 21.719 art. 13 b" } }, USUARIO);
    expect(await db.licitud_contrato.findUnique({ where: { tratamiento_id: r.tratamiento_id } })).toBeNull();
    expect(await db.licitud_fuente_legal.findUnique({ where: { tratamiento_id: r.tratamiento_id } })).not.toBeNull();
  });

  it("una base pendiente no se puede confirmar", async () => {
    const r = await crearRat(db, base("F22"), USUARIO); // F22 Otra finalidad: PENDIENTE_INFORMAR
    expect(r.cat_base_licitud_id).toBe("PENDIENTE_INFORMAR");
    const e = await error(confirmarBase(db, r.tratamiento_id, { base: "PENDIENTE_INFORMAR", licitud: {} }, USUARIO));
    expect(e.errores?.cat_base_licitud_id).toMatch(/pendiente/i);
  });

  it("la regla de la BD impide revisar sin la subtabla de la base (R2, trigger)", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await expect(
      db.tratamiento.update({
        where: { tratamiento_id: r.tratamiento_id },
        data: { estado_base_licitud: "revisado", base_revisada_por: "x", base_revisada_at: new Date() },
      }),
    ).rejects.toThrow(/R2/);
  });

  it("reabrir la base la vuelve a sugerido y borra su prueba", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await confirmarBase(db, r.tratamiento_id, { base: "CONTRATO_PRECONTRACTUAL", licitud: { contrato_ref: "Contrato" } }, USUARIO);
    const reabierta = await reabrirBase(db, r.tratamiento_id, USUARIO);
    expect(reabierta.estado_base_licitud).toBe("sugerido");
    expect(reabierta.base_revisada_por).toBeNull();
    expect(await db.licitud_contrato.findUnique({ where: { tratamiento_id: r.tratamiento_id } })).toBeNull();
  });

  it("con base sugerida, editar la finalidad recalcula la sugerencia", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const editado = await actualizarRat(db, r.tratamiento_id, { cat_finalidad_id: "F09" }, USUARIO); // Marketing: CONSENTIMIENTO
    expect(editado.cat_base_licitud_id).toBe("CONSENTIMIENTO");
  });

  it("obtenerRat marca el cambio si la sugerencia ya no coincide con la base revisada", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await confirmarBase(db, r.tratamiento_id, { base: "CONTRATO_PRECONTRACTUAL", licitud: { contrato_ref: "Contrato" } }, USUARIO);
    await db.tratamiento.update({ where: { tratamiento_id: r.tratamiento_id }, data: { cat_finalidad_id: "F09" } });
    const rat = await obtenerRat(db, r.tratamiento_id);
    expect(rat?.sugerenciaBase.cambio).toBe(true);
    expect(rat?.estado_base_licitud).toBe("revisado");
    expect(rat?.estado_registro).toBe(ESTADO.BORRADOR);
  });
});
