import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { ErrorDominio } from "../rat/errors";
import { crearSolicitudArco, liberarSolicitud, tomarSolicitud } from "./service";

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
  for (const [id, correo] of [[ADMIN_A, "arco-a@rat.local"], [ADMIN_B, "arco-b@rat.local"]] as const) {
    await db.usuario_administrador.upsert({
      where: { correo_electronico: correo },
      create: { usuario_id: id, correo_electronico: correo, tipo_rol: "ADMIN", password_hash: "x" },
      update: {},
    });
  }
});

beforeEach(async () => {
  await db.auditoria.deleteMany();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
});

afterAll(() => db.$disconnect());

describe("solicitud ARCO: creación (HU-02)", () => {
  it("nace en Recibida con plazo de 30 días y crea el titular", async () => {
    const ahora = new Date("2026-11-19T10:00:00Z");
    const s = await crearSolicitudArco(db, entrada(), ahora);

    expect(s.estado_arco_id).toBe("RECIBIDA");
    expect(s.fecha_hora_limite?.toISOString()).toBe("2026-12-19T10:00:00.000Z");
    expect(s.numero_caso).toMatch(/^ARCO-2026-[0-9A-F]{6}$/);

    const titular = await db.titulares.findUniqueOrThrow({ where: { rut: "12345678-5" } });
    expect(titular.nombre_completo).toBe("Ana Pérez Soto");
    expect(titular.correo_titular).toBe("ana@ejemplo.cl"); // correo normalizado a minúsculas
  });

  it("un titular con el mismo RUT y datos reutiliza su registro", async () => {
    await crearSolicitudArco(db, entrada());
    await crearSolicitudArco(db, entrada({ soli_tipo: "Supresión", descripcion: "Eliminar mis datos." }));

    expect(await db.titulares.count()).toBe(1);
    expect(await db.solicitud_arco.count()).toBe(2);
  });

  it("rechaza un RUT ya registrado con otro nombre o correo (no sobrescribe datos de contacto)", async () => {
    await crearSolicitudArco(db, entrada());
    const e = await error(crearSolicitudArco(db, entrada({ correo_titular: "otra@ejemplo.cl" })));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores?.rut).toBeDefined();
    expect(await db.titulares.findUniqueOrThrow({ where: { rut: "12345678-5" } })).toMatchObject({
      correo_titular: "ana@ejemplo.cl",
    });
  });

  it("valida antes de tocar la BD", async () => {
    const e = await error(crearSolicitudArco(db, entrada({ rut: "12.345.678-4", politica_aceptada: false })));
    expect(e.errores).toMatchObject({ rut: expect.any(String), politica_aceptada: expect.any(String) });
    expect(await db.titulares.count()).toBe(0);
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
