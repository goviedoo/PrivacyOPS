import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ErrorDominio } from "../rat/errors";
import { cambiarEstadoArco, crearSolicitudArco, liberarSolicitud, tomarSolicitud } from "./service";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { listarAuditoria } from "../auditoria/consulta";

// Corre contra MySQL real (rat_test, reconstruida por tests/global-setup.ts). Limpia sólo tablas ARCO.
const db = new PrismaClient();
const ADMIN_A = "USR-ARCO-A";
const ADMIN_B = "USR-ARCO-B";

const entrada = (over: Record<string, unknown> = {}) => ({
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez Soto",
  correo_titular: "Ana@Ejemplo.cl",
  soli_tipo: "Acceso",
  descripcion: "Quiero saber qué datos tienen de mí.",
  politica_aceptada: true,
  ...over,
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
  for (const [id, correo] of [[ADMIN_A, "arco-a@rat.local"], [ADMIN_B, "arco-b@rat.local"], ["USR-ARCO-C", "arco-c@rat.local"]] as const) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: correo },
      create: { usuario_id: id, correo_electronico: correo, tipo_rol: "OPERATIVO", password_hash: "x" },
      update: {},
    });
  }
});

// HU-06: el titular debe existir previamente; esta fixture es el titular "cargado" de los tests.
const titularCargado = () => ({ rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" });

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  await db.titulares.create({ data: { titulares_id: "TIT-TEST", ...titularCargado() } });
});

afterAll(() => db.$disconnect());

describe("solicitud ARCO: creación (HU-02)", () => {
  it("nace en Recibida con plazo de 30 días y se vincula al titular cargado", async () => {
    const ahora = new Date("2026-11-19T10:00:00Z");
    const s = await crearSolicitudArco(db, entrada(), ahora);

    expect(s.estado_arco_id).toBe("RECIBIDA");
    expect(s.fecha_hora_limite?.toISOString()).toBe("2026-12-19T10:00:00.000Z");
    expect(s.numero_caso).toMatch(/^ARCO-2026-[0-9A-F]{6}$/);

    // 31 dic 2026, 22:00 en Santiago (ya 1 ene 2027 en UTC): el número de caso lleva el año de Santiago.
    const finDeAnio = await crearSolicitudArco(db, entrada(), new Date("2027-01-01T01:00:00Z"));
    expect(finDeAnio.numero_caso).toMatch(/^ARCO-2026-[0-9A-F]{6}$/);

    expect(await db.titulares.count()).toBe(1);
    const fila = await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: s.solicitud_arco_id } });
    expect(fila.titulares_id).toBe("TIT-TEST");
    expect(fila.correo_titular).toBe("ana@ejemplo.cl"); // correo normalizado a minúsculas
  });

  it("un titular con el mismo RUT y datos reutiliza su registro", async () => {
    await crearSolicitudArco(db, entrada());
    await crearSolicitudArco(db, entrada({ soli_tipo: "Supresión", descripcion: "Eliminar mis datos." }));

    expect(await db.titulares.count()).toBe(1);
    expect(await db.solicitud_arco.count()).toBe(2);
  });

  // HU-06 (acreditación implícita): nombre o correo distintos al cargado → no se crea, error genérico.
  it("RUT registrado con otro nombre o correo: no crea la solicitud y no altera el titular", async () => {
    const e = await error(crearSolicitudArco(db, entrada({ nombre_completo: "Otro Nombre Distinto" })));
    expect(e.codigo).toBe("NO_VERIFICADO");
    expect(e.errores).toBeUndefined();
    expect(await db.solicitud_arco.count()).toBe(0);
    expect(await db.titulares.findUniqueOrThrow({ where: { rut: "12345678-5" } })).toMatchObject(titularCargado());
  });

  // SEC-02: el RUT desconocido produce el mismo error que un dato incorrecto (no revela qué RUT existe).
  it("RUT no cargado en el sistema: mismo error genérico que un dato incorrecto", async () => {
    const desconocido = await error(crearSolicitudArco(db, entrada({ rut: "11.111.111-1", nombre_completo: "Otra Persona Real" })));
    const incorrecto = await error(crearSolicitudArco(db, entrada({ correo_titular: "otra@ejemplo.cl" })));
    expect(desconocido.codigo).toBe(incorrecto.codigo);
    expect(desconocido.message).toBe(incorrecto.message);
    expect(await db.solicitud_arco.count()).toBe(0);
  });

  it("coincide ignorando mayúsculas y espacios extra en el nombre", async () => {
    const s = await crearSolicitudArco(db, entrada({ nombre_completo: "  ANA   pérez soto " }));
    expect(s.estado_arco_id).toBe("RECIBIDA");
  });

  it("valida antes de tocar la BD", async () => {
    const e = await error(crearSolicitudArco(db, entrada({ rut: "12.345.678-4", politica_aceptada: false })));
    expect(e.errores).toMatchObject({ rut: expect.any(String), politica_aceptada: expect.any(String) });
    expect(await db.solicitud_arco.count()).toBe(0);
  });
});

describe("solicitud ARCO: toma exclusiva (activo)", () => {
  it("el primer administrador la toma; el segundo recibe conflicto", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());

    const tomada = await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    expect(tomada.activo).toBe(true);
    expect(tomada.usuario_activo_id).toBe(ADMIN_A);

    const e = await error(tomarSolicitud(db, solicitud_arco_id, ADMIN_B));
    expect(e.codigo).toBe("CONFLICTO");
    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } })).usuario_activo_id).toBe(ADMIN_A);
  });

  it("dos tomas simultáneas: sólo una gana", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    const resultados = await Promise.allSettled([
      tomarSolicitud(db, solicitud_arco_id, ADMIN_A),
      tomarSolicitud(db, solicitud_arco_id, ADMIN_B),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await db.historial_solicitud_arco.count()).toBe(1);
  });

  it("tomar de nuevo por quien ya la tiene es idempotente y no duplica el historial", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    expect(await db.historial_solicitud_arco.count()).toBe(1);
  });

  it("sólo quien la tomó puede liberarla; después otro puede tomarla", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);

    const e = await error(liberarSolicitud(db, solicitud_arco_id, ADMIN_B));
    expect(e.codigo).toBe("CONFLICTO");

    expect(await liberarSolicitud(db, solicitud_arco_id, ADMIN_A)).toEqual({ solicitud_arco_id, activo: false });
    const fila = await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } });
    expect(fila.activo).toBe(false);
    expect(fila.usuario_activo_id).toBeNull();

    expect((await tomarSolicitud(db, solicitud_arco_id, ADMIN_B)).usuario_activo_id).toBe(ADMIN_B);
  });

  it("liberar una solicitud no tomada es conflicto; una inexistente, no encontrada", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    expect((await error(liberarSolicitud(db, solicitud_arco_id, ADMIN_A))).codigo).toBe("CONFLICTO");
    expect((await error(tomarSolicitud(db, "NO-EXISTE", ADMIN_A))).codigo).toBe("NO_ENCONTRADO");
  });

  it("la BD rechaza activo = true sin administrador asignado", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await expect(
      db.solicitud_arco.update({ where: { solicitud_arco_id }, data: { activo: true } }),
    ).rejects.toThrow();
  });

  it("toda toma y liberación queda en auditoría", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await liberarSolicitud(db, solicitud_arco_id, ADMIN_A);
    const acciones = (await db.auditoria.findMany({ orderBy: { fecha_hora: "asc" } })).map((a) => a.accion);
    expect(acciones).toEqual([`TOMAR ${solicitud_arco_id}`, `LIBERAR ${solicitud_arco_id}`]);
  });
});

describe("solicitud ARCO: cambio de estado sobre una vista desactualizada", () => {
  it("rechaza (409) si la solicitud ya no está en el estado que se veía en pantalla, sin cambiarla", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    // Pestaña 1 la pasa a revisión; la pestaña 2 todavía la veía "Recibida" e intenta rechazarla.
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A, "RECIBIDA");
    const e = await error(cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", "No procede", ADMIN_A, "RECIBIDA"));
    expect(e.codigo).toBe("CONFLICTO");
    const s = await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } });
    expect(s.estado_arco_id).toBe("EN_PROCESO");
    expect(s.activo).toBe(true);
  });

  it("acepta el cambio cuando el estado visto coincide con el actual", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    const s = await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A, "RECIBIDA");
    expect(s.estado_arco_id).toBe("EN_PROCESO");
  });

  it("dos rechazos/aceptaciones simultáneos desde la misma vista: solo uno se aplica", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    const resultados = await Promise.allSettled([
      cambiarEstadoArco(db, solicitud_arco_id, "RESPONDIDA", "Se entregan los datos", ADMIN_A, "EN_PROCESO"),
      cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", "No procede", ADMIN_A, "EN_PROCESO"),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

describe("solicitud ARCO: cambio de estado", () => {
  it("quien la tiene tomada avanza el estado y deja auditoría e historial", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    const s = await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    expect(s.estado_arco_id).toBe("EN_PROCESO");
    expect(await db.historial_solicitud_arco.count({ where: { solicitud_arco_id } })).toBe(2);
    const acciones = (await db.auditoria.findMany({ orderBy: { fecha_hora: "asc" } })).map((a) => a.accion);
    expect(acciones).toContain(`ESTADO ${solicitud_arco_id} RECIBIDA -> EN_PROCESO`);
  });

  it("la auditoría del cambio de estado incluye el motivo, recortado a 500 caracteres con \"…\"", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "RESPONDIDA", "Rectificación realizada", ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "CERRADA", "x".repeat(600), ADMIN_A);
    const acciones = (await db.auditoria.findMany({ orderBy: { fecha_hora: "asc" } })).map((a) => a.accion);
    expect(acciones).toContain(`ESTADO ${solicitud_arco_id} EN_PROCESO -> RESPONDIDA: Rectificación realizada`);
    expect(acciones).toContain(`ESTADO ${solicitud_arco_id} RESPONDIDA -> CERRADA: ${"x".repeat(500)}…`);
  });

  it("el justificativo no puede superar 5000 caracteres (422) y no cambia el estado", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    const e = await error(cambiarEstadoArco(db, solicitud_arco_id, "RESPONDIDA", "a".repeat(5001), ADMIN_A));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toEqual({ justificativo: "Máximo 5000 caracteres" });
    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } })).estado_arco_id).toBe("EN_PROCESO");
    await cambiarEstadoArco(db, solicitud_arco_id, "RESPONDIDA", "a".repeat(5000), ADMIN_A);
  });

  it("sin tomarla, o tomada por otro, no se puede cambiar el estado", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    expect((await error(cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A))).codigo).toBe("CONFLICTO");
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    expect((await error(cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_B))).codigo).toBe("CONFLICTO");
    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } })).estado_arco_id).toBe("RECIBIDA");
  });

  it("rechaza transiciones no permitidas", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    const e = await error(cambiarEstadoArco(db, solicitud_arco_id, "CERRADA", "Motivo", ADMIN_A));
    expect(e.codigo).toBe("CONFLICTO");
  });

  it("Rechazada y Cerrada exigen justificativo", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    const e = await error(cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", "   ", ADMIN_A));
    expect(e.errores).toHaveProperty("justificativo");
    expect((await error(cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", null, ADMIN_A))).codigo).toBe("VALIDACION");
    const ok = await cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", "Fuera de alcance de la ley", ADMIN_A);
    expect(ok.justificativo).toBe("Fuera de alcance de la ley");
  });

  it("al llegar a Cerrada la solicitud se libera y ya no se puede tomar", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "RESPONDIDA", "Rectificación realizada", ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "CERRADA", "Caso resuelto", ADMIN_A);
    const fila = await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } });
    expect(fila.activo).toBe(false);
    expect(fila.usuario_activo_id).toBeNull();
    expect((await error(tomarSolicitud(db, solicitud_arco_id, ADMIN_B))).codigo).toBe("CONFLICTO");
  });
});

describe("solicitud ARCO: relevo por inactividad", () => {
  // Deja la última actividad de la toma en `minutos` atrás.
  async function envejecer(solicitudId: string, minutos: number) {
    const hace = new Date(Date.now() - minutos * 60_000);
    await db.historial_solicitud_arco.updateMany({ where: { solicitud_arco_id: solicitudId }, data: { fecha_hora: hace } });
  }

  it("otro administrador no puede tomar una solicitud con actividad reciente", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await envejecer(solicitud_arco_id, 10);
    expect((await error(tomarSolicitud(db, solicitud_arco_id, ADMIN_B))).codigo).toBe("CONFLICTO");
  });

  it("tras 30 minutos sin actividad, otro administrador la toma y queda auditado", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await envejecer(solicitud_arco_id, 31);
    const s = await tomarSolicitud(db, solicitud_arco_id, ADMIN_B);
    expect(s.usuario_activo_id).toBe(ADMIN_B);
    const acciones = (await db.auditoria.findMany({ orderBy: { fecha_hora: "asc" } })).map((a) => a.accion);
    expect(acciones).toContain(`TOMAR ${solicitud_arco_id} (relevo por inactividad de ${ADMIN_A})`);
    // El titular anterior ya no puede actuar sobre la solicitud.
    expect((await error(cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A))).codigo).toBe("CONFLICTO");
  });

  it("dos administradores compitiendo por una toma inactiva: sólo uno se queda con ella", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await envejecer(solicitud_arco_id, 60);
    const resultados = await Promise.allSettled([
      tomarSolicitud(db, solicitud_arco_id, ADMIN_B),
      tomarSolicitud(db, solicitud_arco_id, "USR-ARCO-C"),
    ]);
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
  });
});

// HU-34: la auditoría ARCO+ guarda entidad "arco", el id de la solicitud y el estado antes/después.
// Sin depender del orden por fecha_hora: ESTADO terminal y LIBERAR van en la misma tx y pueden empatar.
describe("solicitud ARCO: auditoría estructurada", () => {
  it("tomar, cambiar estado y liberar dejan entidad arco y entidad_id; el estado va en valor_anterior/valor_nuevo", async () => {
    const { solicitud_arco_id } = await crearSolicitudArco(db, entrada());
    await tomarSolicitud(db, solicitud_arco_id, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "EN_PROCESO", null, ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "RECHAZADA", "No procede", ADMIN_A);
    await cambiarEstadoArco(db, solicitud_arco_id, "CERRADA", "Cierre", ADMIN_A); // terminal: también LIBERAR

    const logs = await db.auditoria.findMany();
    expect(logs.map((l) => l.accion.split(" ")[0]).sort()).toEqual(["ESTADO", "ESTADO", "ESTADO", "LIBERAR", "TOMAR"]);
    expect(logs.every((l) => l.entidad === "arco" && l.entidad_id === solicitud_arco_id)).toBe(true);
    const estado = (de: string, a: string) => logs.find((l) => l.accion.startsWith(`ESTADO ${solicitud_arco_id} ${de} -> ${a}`))!;
    const enProceso = estado("RECIBIDA", "EN_PROCESO");
    expect(JSON.parse(enProceso.valor_anterior!)).toEqual({ estado_arco_id: "RECIBIDA" });
    expect(JSON.parse(enProceso.valor_nuevo!)).toEqual({ estado_arco_id: "EN_PROCESO" });
    const rechazada = estado("EN_PROCESO", "RECHAZADA");
    expect(JSON.parse(rechazada.valor_anterior!)).toEqual({ estado_arco_id: "EN_PROCESO" });
    expect(JSON.parse(rechazada.valor_nuevo!)).toEqual({ estado_arco_id: "RECHAZADA", justificativo: "No procede" });

    const res = await listarAuditoria(db, { page: 1, pageSize: 20, modulo: "arco" });
    expect(res.total).toBe(5);
  });
});
