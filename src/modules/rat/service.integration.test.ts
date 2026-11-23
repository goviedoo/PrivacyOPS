import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actualizarRat, cambiarEstado, confirmarBase, crearRat, listarRat, obtenerRat } from "./service";
import { ErrorDominio } from "./errors";
import { ESTADO } from "./dominios";
import { errorDominio } from "@/lib/api";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";

// Corre contra MySQL real (base rat_test, reconstruida por tests/global-setup.ts). Limpia sólo tablas RAT.
const db = new PrismaClient();
const USUARIO = "USR-TEST";

// Catálogos del seed: F01 (Nómina) admite excepción sensible y sugiere CONTRATO_PRECONTRACTUAL y OBLIGACION_LEGAL.
const base = () => ({
  proceso: "Nómina",
  actividad_tratamiento: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH",
  cat_finalidad_id: "F01",
  finalidad_especifica: "Pagar remuneraciones",
  cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente",
  mecanismo_obtencion: "Contrato",
  operaciones: "Registro y cálculo",
  sistemas: "Sistema de nómina",
  intervienen_terceros: "No",
  transferencia_internacional: "No",
  plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal laboral",
  medidas_seguridad: "Acceso por rol",
  evidencia_seguridad: "Política de seguridad v2",
  medio_informacion: "Cláusula contractual",
  canal_derechos: "correo",
});
const completo = () => ({
  ...base(),
  fundamento_licitud: "Art. 13 c",
  evidencia_licitud: "contrato firmado",
  validado_por_cargo: "DPO",
  fecha_ultima_revision: "2026-10-01",
});
const LICITUD_CONTRATO = { contrato_ref: "Contrato v1" };

async function error(p: Promise<unknown>): Promise<ErrorDominio> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorDominio) return e;
    throw e;
  }
  throw new Error("se esperaba ErrorDominio");
}

// Confirma la base sugerida (la primera) con la prueba que exige.
async function confirmarBaseDePrueba(id: string) {
  const rat = await obtenerRat(db, id);
  return confirmarBase(db, id, { base: rat!.sugerenciaBase.candidatos[0], licitud: LICITUD_CONTRATO }, USUARIO);
}

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: "test@rat.local" },
    create: { usuario_id: USUARIO, correo_electronico: "test@rat.local", tipo_rol: "OPERATIVO", password_hash: "x" },
    update: {},
  });
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.tratamiento.deleteMany(); // cascada: subtablas de licitud y terceros
  await db.referencia_evidencia.deleteMany();
});

afterAll(() => db.$disconnect());

describe("RAT (MySQL real)", () => {
  it("crear deja Borrador con id secuencial y auditoría", async () => {
    const r1 = await crearRat(db, base(), USUARIO);
    const r2 = await crearRat(db, base(), USUARIO);
    expect(r1.tratamiento_id).toBe("RAT-001");
    expect(r2.tratamiento_id).toBe("RAT-002");
    expect(r1.estado_registro).toBe(ESTADO.BORRADOR);
    expect(r1.cat_base_licitud_id).toBe("CONTRATO_PRECONTRACTUAL"); // primera base de F01
    expect(r1.estado_base_licitud).toBe("sugerido");
    const logs = await db.auditoria.findMany({ where: { accion: { startsWith: "CREAR RAT-001" } } });
    expect(logs).toHaveLength(1);
    expect(logs[0].usuario_id).toBe(USUARIO);
  });

  it("crear guarda el área propietaria por nombre y reutiliza la misma área", async () => {
    const r1 = await crearRat(db, base(), USUARIO);
    const r2 = await crearRat(db, base(), USUARIO);
    expect(r1.area_propietaria_id).toBe(r2.area_propietaria_id);
    const area = await db.area_propietaria.findUniqueOrThrow({ where: { area_prop_id: r1.area_propietaria_id } });
    expect(area.nombre).toBe("RRHH");
  });

  it("crear sin campos obligatorios devuelve errores por campo", async () => {
    const e = await error(crearRat(db, { proceso: "" }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores?.proceso).toBe("Obligatorio");
    expect(e.errores?.cat_finalidad_id).toBe("Obligatorio");
  });

  it("En revisión sin campos requeridos se rechaza y el estado no cambia", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(Object.keys(e.errores ?? {})).toEqual(["fundamento_licitud"]);
    expect((await obtenerRat(db, r.tratamiento_id))?.estado_registro).toBe(ESTADO.BORRADOR);
  });

  it("flujo completo: cada transición queda en la auditoría con el estado anterior y el nuevo", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.VALIDADO }, USUARIO);

    const logs = await db.auditoria.findMany({ where: { accion: { startsWith: `CAMBIAR_ESTADO ${r.tratamiento_id}` } }, orderBy: { fecha_hora: "asc" } });
    expect(logs.map((l) => l.accion)).toEqual([
      `CAMBIAR_ESTADO ${r.tratamiento_id}: Borrador -> En revisión (sin validar)`,
      `CAMBIAR_ESTADO ${r.tratamiento_id}: En revisión (sin validar) -> Validado`,
    ]);
    expect((await obtenerRat(db, r.tratamiento_id))?.estadoRevision).toBe("VIGENTE");
  });

  it("devolver a Borrador y dar de baja exigen motivo; el motivo queda en la auditoría", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    expect((await error(cambiarEstado(db, r.tratamiento_id, { a: ESTADO.BORRADOR }, USUARIO))).codigo).toBe("MOTIVO_REQUERIDO");
    await confirmarBaseDePrueba(r.tratamiento_id);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.VALIDADO }, USUARIO);
    expect((await error(cambiarEstado(db, r.tratamiento_id, { a: ESTADO.DADO_DE_BAJA, motivo: "  " }, USUARIO))).codigo).toBe("MOTIVO_REQUERIDO");
    expect((await obtenerRat(db, r.tratamiento_id))?.estado_registro).toBe(ESTADO.VALIDADO);

    const baja = await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.DADO_DE_BAJA, motivo: "Fin del servicio" }, USUARIO);
    expect(baja.estado_registro).toBe(ESTADO.DADO_DE_BAJA);
    const log = await db.auditoria.findFirst({ where: { accion: { contains: "Fin del servicio" } } });
    expect(log?.accion).toContain("Validado -> Dado de baja");
  });

  it("editar un Validado lo pasa a En revisión (queda en la auditoría)", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.VALIDADO }, USUARIO);

    const editado = await actualizarRat(db, r.tratamiento_id, { proceso: "Nómina 2" }, USUARIO);
    expect(editado.estado_registro).toBe(ESTADO.EN_REVISION);
    expect(editado.proceso).toBe("Nómina 2");
    const log = await db.auditoria.findFirst({ where: { accion: { contains: "(Validado -> En revisión (sin validar))" } } });
    expect(log).not.toBeNull();
  });

  it("un RAT dado de baja no se edita", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.VALIDADO }, USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.DADO_DE_BAJA, motivo: "baja" }, USUARIO);
    expect((await error(actualizarRat(db, r.tratamiento_id, { proceso: "x" }, USUARIO))).codigo).toBe("NO_EDITABLE");
  });

  it("listar filtra por estado_registro y estado de revisión", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await actualizarRat(db, r.tratamiento_id, { fecha_ultima_revision: "2025-01-01" }, USUARIO);
    await crearRat(db, base(), USUARIO);

    expect((await listarRat(db)).length).toBe(2);
    expect((await listarRat(db, { estadoRegistro: ESTADO.BORRADOR })).length).toBe(2);
    const sinFecha = await listarRat(db, { estadoRevision: "SIN_FECHA" });
    expect(sinFecha.map((x) => x.tratamiento_id)).toEqual(["RAT-002"]);
    expect((await listarRat(db, { estadoRevision: "VIGENTE" })).length).toBe(0);
    expect((await listarRat(db, { estadoRevision: "VENCIDA" })).map((x) => x.tratamiento_id)).toEqual(["RAT-001"]);
  });

  it("rechaza un código de catálogo inexistente con VALIDACION (no 500 de FK)", async () => {
    await expect(crearRat(db, { ...base(), cat_finalidad_id: "F99" }, USUARIO)).rejects.toMatchObject({
      codigo: "VALIDACION",
      errores: { cat_finalidad_id: "Selecciona una opción válida" },
    });
  });

  it("crear rechaza no-texto y longitudes excedidas con VALIDACION (422, no 500 de la BD)", async () => {
    const e = await error(crearRat(db, { ...base(), proceso: 123, actividad_tratamiento: "a".repeat(151) }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toEqual({ proceso: "Debe ser texto", actividad_tratamiento: "Máximo 150 caracteres" });
    expect(errorDominio(e).status).toBe(422);
    expect(await db.tratamiento.count()).toBe(0);
  });

  it("crear rechaza un nombre de área de más de 120 caracteres con VALIDACION", async () => {
    const e = await error(crearRat(db, { ...base(), area_propietaria: "a".repeat(121) }, USUARIO));
    expect(e.errores).toEqual({ area_propietaria: "Máximo 120 caracteres" });
    expect(await db.area_propietaria.count({ where: { nombre: "a".repeat(121) } })).toBe(0);
  });

  it("editar: un área vaciada da VALIDACION (422) y no se sustituye por la anterior", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(actualizarRat(db, r.tratamiento_id, { area_propietaria: "" }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toEqual({ area_propietaria: "Obligatorio" });
    expect(errorDominio(e).status).toBe(422);
    const actual = await obtenerRat(db, r.tratamiento_id);
    expect(actual?.area_propietaria).toBe("RRHH");
  });

  it("editar rechaza un campo de texto con tipo incorrecto (422)", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(actualizarRat(db, r.tratamiento_id, { sistemas: ["x"] }, USUARIO));
    expect(e.errores).toEqual({ sistemas: "Debe ser texto" });
  });

  it("confirmar base rechaza datos de licitud de tipo incorrecto o demasiado largos (422)", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    const rat = await obtenerRat(db, r.tratamiento_id);
    const sugerida = rat!.sugerenciaBase.candidatos[0];

    const noTexto = await error(confirmarBase(db, r.tratamiento_id, { base: sugerida, licitud: { contrato_ref: 42 } }, USUARIO));
    expect(noTexto.errores).toEqual({ contrato_ref: "Debe ser texto" });
    const largo = await error(confirmarBase(db, r.tratamiento_id, { base: sugerida, licitud: { contrato_ref: "c".repeat(256) } }, USUARIO));
    expect(largo.errores).toEqual({ contrato_ref: "Máximo 255 caracteres" });
    expect(errorDominio(largo).status).toBe(422);
    expect((await obtenerRat(db, r.tratamiento_id))?.estado_base_licitud).toBe("sugerido");
  });
});
