import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { actualizarRat, cambiarEstado, confirmarBase, crearRat, listarRat, obtenerRat, reabrirBase } from "./service";
import { ErrorDominio } from "./errors";
import { ESTADO } from "./dominios";
import { errorDominio } from "@/lib/api";
import { listarAuditoria } from "../auditoria/consulta";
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

// HU-16/HU-34: la auditoría RAT guarda entidad "rat", el id del RAT y los valores antes/después.
// Sin depender del orden por fecha_hora (dos filas pueden caer en el mismo milisegundo): se buscan por acción.
describe("RAT: auditoría estructurada (MySQL real)", () => {
  const filas = (id: string) => db.auditoria.findMany({ where: { entidad_id: id } });
  const json = (v: string | null) => (v === null ? null : JSON.parse(v));
  async function unaFila(id: string, prefijo: string) {
    const encontradas = (await filas(id)).filter((l) => l.accion.startsWith(`${prefijo} ${id}`));
    expect(encontradas).toHaveLength(1);
    return encontradas[0];
  }

  it("crear, cambiar estado y confirmar base dejan entidad rat y entidad_id", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);

    const logs = await filas(r.tratamiento_id);
    expect(logs.map((l) => l.accion.split(" ")[0]).sort()).toEqual(["CAMBIAR_ESTADO", "CONFIRMAR_BASE", "CREAR"]);
    expect(logs.every((l) => l.entidad === "rat")).toBe(true);

    const crear = await unaFila(r.tratamiento_id, "CREAR");
    expect(crear.valor_anterior).toBeNull();
    expect(json(crear.valor_nuevo)).toEqual({
      estado_registro: ESTADO.BORRADOR,
      cat_base_licitud_id: "CONTRATO_PRECONTRACTUAL",
      estado_base_licitud: "sugerido",
    });
    const estado = await unaFila(r.tratamiento_id, "CAMBIAR_ESTADO");
    expect(json(estado.valor_anterior)).toEqual({ estado_registro: ESTADO.BORRADOR });
    expect(json(estado.valor_nuevo)).toEqual({ estado_registro: ESTADO.EN_REVISION });
    const confirmar = await unaFila(r.tratamiento_id, "CONFIRMAR_BASE");
    expect(json(confirmar.valor_anterior)).toEqual({ estado_base_licitud: "sugerido" });
    expect(json(confirmar.valor_nuevo)).toEqual({ estado_base_licitud: "revisado" });
  });

  it("reabrir la base deja entidad rat y el paso de revisado a sugerido", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);
    await reabrirBase(db, r.tratamiento_id, USUARIO);
    const reabrir = await unaFila(r.tratamiento_id, "REABRIR_BASE");
    expect(reabrir.entidad).toBe("rat");
    expect(json(reabrir.valor_anterior)).toEqual({ estado_base_licitud: "revisado" });
    expect(json(reabrir.valor_nuevo)).toEqual({ estado_base_licitud: "sugerido" });
  });

  it("el motivo del cambio de estado va en valor_nuevo, recortado a 500 caracteres", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.BORRADOR, motivo: "m".repeat(600) }, USUARIO);
    const devolver = (await filas(r.tratamiento_id)).find((l) => l.accion.includes("-> Borrador"))!;
    expect(devolver.accion.endsWith(`motivo: ${"m".repeat(500)}…`)).toBe(true);
    expect(json(devolver.valor_anterior)).toEqual({ estado_registro: ESTADO.EN_REVISION });
    expect(json(devolver.valor_nuevo)).toEqual({ estado_registro: ESTADO.BORRADOR, motivo: `${"m".repeat(500)}…` });
  });

  it("editar guarda solo los campos cambiados (fecha como YYYY-MM-DD) y el cambio de estado", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO);
    await confirmarBaseDePrueba(r.tratamiento_id);
    await cambiarEstado(db, r.tratamiento_id, { a: ESTADO.VALIDADO }, USUARIO);

    // responsable_interno se envía con el mismo valor: no es un cambio.
    await actualizarRat(
      db,
      r.tratamiento_id,
      { proceso: "Nómina 2", fecha_ultima_revision: "2026-11-01", responsable_interno: "Jefe de RRHH" },
      USUARIO,
    );
    const editar = await unaFila(r.tratamiento_id, "EDITAR");
    expect(editar.entidad).toBe("rat");
    // La acción nombra solo lo que cambió (no responsable_interno, enviado igual), y el estado aparte.
    expect(editar.accion).toBe(
      `EDITAR ${r.tratamiento_id}: proceso, fecha_ultima_revision (${ESTADO.VALIDADO} -> ${ESTADO.EN_REVISION})`,
    );
    expect(json(editar.valor_anterior)).toEqual({
      proceso: "Nómina",
      fecha_ultima_revision: "2026-10-01",
      estado_registro: ESTADO.VALIDADO,
    });
    expect(json(editar.valor_nuevo)).toEqual({
      proceso: "Nómina 2",
      fecha_ultima_revision: "2026-11-01",
      estado_registro: ESTADO.EN_REVISION,
    });
  });

  it("editar sin cambios reales deja valor_anterior y valor_nuevo en null", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await actualizarRat(db, r.tratamiento_id, { proceso: "Nómina", responsable_interno: "Jefe de RRHH" }, USUARIO);
    const editar = await unaFila(r.tratamiento_id, "EDITAR");
    expect(editar.entidad).toBe("rat");
    expect(editar.accion).toBe(`EDITAR ${r.tratamiento_id}: sin cambios`);
    expect(editar.valor_anterior).toBeNull();
    expect(editar.valor_nuevo).toBeNull();
  });

  it("editar textos largos guarda el RAT completo y la auditoría recortada a 500 caracteres", async () => {
    const r = await crearRat(db, base(), USUARIO);
    // Tres TEXT de 40.000 caracteres: sin recorte, el JSON superaría el TEXT de la auditoría y haría rollback.
    const largo = (c: string) => c.repeat(40_000);
    const editado = await actualizarRat(
      db,
      r.tratamiento_id,
      { descripcion: largo("d"), operaciones: largo("o"), medidas_seguridad: largo("s") },
      USUARIO,
    );
    expect(editado.descripcion).toBe(largo("d"));
    const nuevo = json((await unaFila(r.tratamiento_id, "EDITAR")).valor_nuevo);
    expect(nuevo).toEqual({
      descripcion: `${"d".repeat(500)}…`,
      operaciones: `${"o".repeat(500)}…`,
      medidas_seguridad: `${"s".repeat(500)}…`,
    });
  });

  it("el filtro por módulo rat de la consulta de auditoría devuelve esas filas", async () => {
    const r = await crearRat(db, base(), USUARIO);
    await actualizarRat(db, r.tratamiento_id, { proceso: "Nómina 2" }, USUARIO);
    const res = await listarAuditoria(db, { page: 1, pageSize: 20, modulo: "rat" });
    expect(res.total).toBe(2);
    expect(res.items.every((i) => i.entidad === "rat" && i.entidad_id === r.tratamiento_id)).toBe(true);
  });
});

// HU-15 criterio 4: reglas condicionales desde Borrador (condicionales.ts), en el alta y en cada edición.
describe("RAT: validación condicional (MySQL real)", () => {
  it("crear con transferencia Sí sin países ni mecanismo se rechaza con el motivo", async () => {
    const e = await error(crearRat(db, { ...base(), transferencia_internacional: "Sí", mecanismo_transferencia: "NO_APLICA" }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toEqual({
      paises_destino: "Obligatorio: hay transferencia internacional",
      mecanismo_transferencia: "Elige el mecanismo habilitante: hay transferencia internacional (no vale NO APLICA ni PENDIENTE)",
    });
    expect(await db.tratamiento.count()).toBe(0);
  });

  it("crear con terceros Sí exige encargados; con todo informado se guarda", async () => {
    const e = await error(crearRat(db, { ...base(), intervienen_terceros: "Sí" }, USUARIO));
    expect(e.errores).toEqual({ encargados_destinatarios: "Obligatorio: intervienen encargados o destinatarios" });
    const r = await crearRat(
      db,
      { ...base(), intervienen_terceros: "Sí", encargados_destinatarios: "Proveedor de nómina", transferencia_internacional: "Sí", paises_destino: "EE.UU.", mecanismo_transferencia: "GARANTIAS_CLAUSULAS" },
      USUARIO,
    );
    expect(r).toMatchObject({ encargados_destinatarios: "Proveedor de nómina", paises_destino: "EE.UU.", mecanismo_transferencia: "GARANTIAS_CLAUSULAS" });
  });

  it("EIPD: la categoría Sensible (D10) o Especial (D09) la exige; Personal (D01) no", async () => {
    for (const dato of ["D10", "D09"]) {
      const e = await error(crearRat(db, { ...base(), categoria_dato_max_id: dato }, USUARIO));
      expect(e.errores).toEqual({ referencia_eipd: "Obligatorio: se tratan datos sensibles o de categoría especial (art. 15 ter d)" });
    }
    const r = await crearRat(db, { ...base(), categoria_dato_max_id: "D10", referencia_eipd: "EIPD-2026-03 v1.2" }, USUARIO);
    expect(r.referencia_eipd).toBe("EIPD-2026-03 v1.2");
    await expect(crearRat(db, { ...base(), gran_escala: "PENDIENTE", usa_ia: "PENDIENTE" }, USUARIO)).resolves.toBeTruthy();
  });

  it("editar un RAT válido a transferencia Sí sin países falla y no cambia nada", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(actualizarRat(db, r.tratamiento_id, { transferencia_internacional: "Sí" }, USUARIO));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores?.paises_destino).toBe("Obligatorio: hay transferencia internacional");
    expect(e.errores?.mecanismo_transferencia).toMatch(/hay transferencia internacional/); // quedó NO_APLICA del alta
    expect((await obtenerRat(db, r.tratamiento_id))?.transferencia_internacional).toBe("No");
  });

  it("editar a gran escala sin EIPD falla con el artículo", async () => {
    const r = await crearRat(db, base(), USUARIO);
    const e = await error(actualizarRat(db, r.tratamiento_id, { gran_escala: "SI" }, USUARIO));
    expect(e.errores).toEqual({ referencia_eipd: "Obligatorio: el tratamiento es a gran escala (art. 15 ter b)" });
  });

  it("responder No limpia los campos dependientes", async () => {
    const r = await crearRat(
      db,
      { ...base(), intervienen_terceros: "Sí", encargados_destinatarios: "Proveedor", transferencia_internacional: "Sí", paises_destino: "Perú", mecanismo_transferencia: "PAIS_NIVEL_ADECUADO" },
      USUARIO,
    );
    const editado = await actualizarRat(db, r.tratamiento_id, { transferencia_internacional: "No", intervienen_terceros: "No" }, USUARIO);
    expect(editado).toMatchObject({ paises_destino: null, mecanismo_transferencia: "NO_APLICA", encargados_destinatarios: null });
    // En el alta también: con No, lo que venga en los dependientes no se guarda.
    const nuevo = await crearRat(db, { ...base(), paises_destino: "Perú", encargados_destinatarios: "X" }, USUARIO);
    expect(nuevo).toMatchObject({ paises_destino: null, mecanismo_transferencia: "NO_APLICA", encargados_destinatarios: null });
  });

  it("cambiarEstado a En revisión rechaza un RAT antiguo que no cumple las reglas", async () => {
    const r = await crearRat(db, completo(), USUARIO);
    // Como un RAT importado: transferencia Sí sin países ni mecanismo (se escribe directo, sin pasar por el servicio).
    await db.tratamiento.update({
      where: { tratamiento_id: r.tratamiento_id },
      data: { transferencia_internacional: "Sí", paises_destino: null, mecanismo_transferencia: null },
    });
    const e = await error(cambiarEstado(db, r.tratamiento_id, { a: ESTADO.EN_REVISION }, USUARIO));
    expect(e.errores).toEqual({
      paises_destino: "Obligatorio: hay transferencia internacional",
      mecanismo_transferencia: "Obligatorio: hay transferencia internacional",
    });
    expect((await obtenerRat(db, r.tratamiento_id))?.estado_registro).toBe(ESTADO.BORRADOR);
  });

  it("la auditoría EDITAR registra la limpieza de los campos dependientes", async () => {
    const r = await crearRat(
      db,
      { ...base(), intervienen_terceros: "Sí", encargados_destinatarios: "Proveedor", transferencia_internacional: "Sí", paises_destino: "Perú", mecanismo_transferencia: "PAIS_NIVEL_ADECUADO" },
      USUARIO,
    );
    await actualizarRat(db, r.tratamiento_id, { transferencia_internacional: "No", intervienen_terceros: "No" }, USUARIO);
    const filas = await db.auditoria.findMany({ where: { entidad_id: r.tratamiento_id } });
    const editar = filas.filter((f) => f.accion.startsWith(`EDITAR ${r.tratamiento_id}`));
    expect(editar).toHaveLength(1);
    expect(JSON.parse(editar[0].valor_nuevo!)).toMatchObject({
      transferencia_internacional: "No",
      intervienen_terceros: "No",
      paises_destino: null,
      mecanismo_transferencia: "NO_APLICA",
      encargados_destinatarios: null,
    });
  });

  it("editar sin enviar la categoría usa la guardada: si es Sensible, exige la EIPD", async () => {
    const r = await crearRat(db, { ...base(), categoria_dato_max_id: "D10", referencia_eipd: "EIPD-1" }, USUARIO);
    const e = await error(actualizarRat(db, r.tratamiento_id, { referencia_eipd: null, proceso: "Nómina 2" }, USUARIO));
    expect(e.errores).toEqual({ referencia_eipd: "Obligatorio: se tratan datos sensibles o de categoría especial (art. 15 ter d)" });
  });
});
