import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { compare } from "bcryptjs";
import { invalidarSesiones, type Sesion } from "../../lib/auth";
import { vaciarAuditoriaDePrueba } from "../../../tests/helpers/auditoria-prueba";
import { ErrorDominio } from "../rat/errors";
import { asignarResponsable, crearSolicitudArco } from "../arco/service";
import { actualizarUsuario, crearUsuario, listarUsuarios, obtenerUsuario } from "./servicio";

// HU-03, HU-04: servicio de cuentas contra rat_test. Prefijo USV- para no chocar con otros tests.
const db = new PrismaClient();
const SA = "USV-SA";
const SA2 = "USV-SA2";
const OP = "USV-OP";
const AUD = "USV-AUD";
const DPO = "USV-DPO";
const PASS = "Clave-segura-123";

const actorSA = (): Sesion => ({ usuarioId: SA, rol: "SUPERADMIN", nombre: "SA" });
const actorOP = (): Sesion => ({ usuarioId: OP, rol: "OPERATIVO", nombre: "OP" });
const actorDPO = (): Sesion => ({ usuarioId: DPO, rol: "DPO", nombre: "DPO" });

const datosNuevo = (correo: string, extra: Partial<Parameters<typeof crearUsuario>[1]> = {}) => ({
  nombre: "Nueva Persona",
  correo_electronico: correo,
  telefono: "+56 9 1234 5678",
  tipo_rol: "AUDITOR",
  password: PASS,
  ...extra,
});

async function error(p: Promise<unknown>): Promise<ErrorDominio> {
  try {
    await p;
  } catch (e) {
    if (e instanceof ErrorDominio) return e;
    throw e;
  }
  throw new Error("se esperaba un ErrorDominio");
}

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "usv-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA" },
    { usuario_id: SA2, correo_electronico: "usv-sa2@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA2" },
    { usuario_id: OP, correo_electronico: "usv-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP" },
    { usuario_id: AUD, correo_electronico: "usv-aud@rat.local", tipo_rol: "AUDITOR", nombre: "Auditora Test" },
    { usuario_id: DPO, correo_electronico: "usv-dpo@rat.local", tipo_rol: "DPO", nombre: "DPO Test" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...u, password_hash: "x", activo: true, version_sesion: 0 },
      update: {},
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  for (const id of [SA, SA2, OP, AUD, DPO]) {
    await db.usuario_administrador.update({ where: { usuario_id: id }, data: { activo: true, version_sesion: 0 } });
  }
  await db.usuario_administrador.update({ where: { usuario_id: AUD }, data: { tipo_rol: "AUDITOR", nombre: "Auditora Test", telefono: null, correo_electronico: "usv-aud@rat.local" } });
  await db.usuario_administrador.update({ where: { usuario_id: SA }, data: { tipo_rol: "SUPERADMIN" } });
  await db.usuario_administrador.update({ where: { usuario_id: OP }, data: { tipo_rol: "OPERATIVO" } });
  await db.usuario_administrador.update({ where: { usuario_id: DPO }, data: { tipo_rol: "DPO" } });
  await db.usuario_administrador.deleteMany({ where: { correo_electronico: { startsWith: "usv-nuevo" } } }).catch(() => undefined);
});

afterAll(() => db.$disconnect());

describe("crearUsuario (HU-03)", () => {
  it("crea una cuenta activa, normaliza el correo y no devuelve ni guarda la contraseña en claro", async () => {
    const v = await crearUsuario(db, datosNuevo("  USV-Nuevo1@RAT.local "), actorSA());
    expect(v.correo_electronico).toBe("usv-nuevo1@rat.local");
    expect(v.activo).toBe(true);
    expect(v.tipo_rol).toBe("AUDITOR");
    expect(v.ultimo_acceso).toBeNull();
    expect(v).not.toHaveProperty("password");
    expect(v).not.toHaveProperty("password_hash");

    const fila = await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: v.usuario_id } });
    expect(fila.password_hash).not.toBe(PASS);
    expect(await compare(PASS, fila.password_hash)).toBe(true);
  });

  it("audita CREAR_USUARIO con entidad, entidad_id y valor nuevo sin contraseña", async () => {
    const v = await crearUsuario(db, datosNuevo("usv-nuevo2@rat.local"), actorSA());
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "CREAR_USUARIO" } });
    expect(a.usuario_id).toBe(SA);
    expect(a.entidad).toBe("usuario");
    expect(a.entidad_id).toBe(v.usuario_id);
    expect(a.valor_nuevo).toContain("usv-nuevo2@rat.local");
    expect(a.valor_nuevo).not.toContain(PASS);
    expect(a.valor_nuevo).not.toMatch(/password|hash/i);
  });

  it("rechaza SUPERADMIN como rol asignable (VALIDACION por campo)", async () => {
    const e = await error(crearUsuario(db, datosNuevo("usv-nuevo3@rat.local", { tipo_rol: "SUPERADMIN" }), actorSA()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("tipo_rol");
  });

  it("valida nombre, correo, teléfono y contraseña sin crear nada", async () => {
    const e = await error(
      crearUsuario(db, { nombre: "  ", correo_electronico: "no-es-correo", telefono: "abc", tipo_rol: "OPERATIVO", password: "corta" }, actorSA()),
    );
    expect(e.codigo).toBe("VALIDACION");
    expect(Object.keys(e.errores ?? {}).sort()).toEqual(["correo_electronico", "nombre", "password", "telefono"]);
    expect(await db.usuario_administrador.count({ where: { correo_electronico: "no-es-correo" } })).toBe(0);
  });

  it("exige al menos una letra y un número en la contraseña", async () => {
    const solo_letras = await error(crearUsuario(db, datosNuevo("usv-nuevo4@rat.local", { password: "solosololetras" }), actorSA()));
    const solo_numeros = await error(crearUsuario(db, datosNuevo("usv-nuevo4@rat.local", { password: "1234567890123" }), actorSA()));
    expect(solo_letras.errores?.password).toBeDefined();
    expect(solo_numeros.errores?.password).toBeDefined();
  });

  it("correo ya registrado (sin distinguir mayúsculas) → CONFLICTO con errors.correo_electronico", async () => {
    const e = await error(crearUsuario(db, datosNuevo("USV-OP@rat.local"), actorSA()));
    expect(e.codigo).toBe("CONFLICTO");
    expect(e.errores).toHaveProperty("correo_electronico");
  });
});

describe("actualizarUsuario (HU-04)", () => {
  it("cambia el rol entre AUDITOR y OPERATIVO, audita CAMBIAR_ROL e invalida sesiones", async () => {
    const v = await actualizarUsuario(db, AUD, { tipo_rol: "OPERATIVO" }, actorSA());
    expect(v.tipo_rol).toBe("OPERATIVO");
    const fila = await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: AUD } });
    expect(fila.version_sesion).toBe(1);
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "CAMBIAR_ROL" } });
    expect(a.valor_anterior).toBe("AUDITOR");
    expect(a.valor_nuevo).toBe("OPERATIVO");
    expect(a.entidad_id).toBe(AUD);
  });

  it("desactiva (lógico), audita DESACTIVAR_USUARIO e invalida sesiones; reactivar audita ACTIVAR_USUARIO", async () => {
    const v = await actualizarUsuario(db, AUD, { activo: false }, actorSA());
    expect(v.activo).toBe(false);
    expect(await db.usuario_administrador.count({ where: { usuario_id: AUD } })).toBe(1);
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: AUD } })).version_sesion).toBe(1);
    expect(await db.auditoria.count({ where: { accion: "DESACTIVAR_USUARIO" } })).toBe(1);

    await actualizarUsuario(db, AUD, { activo: true }, actorSA());
    expect(await db.auditoria.count({ where: { accion: "ACTIVAR_USUARIO" } })).toBe(1);
  });

  it("edita nombre, correo y teléfono con ACTUALIZAR_USUARIO sin invalidar sesiones", async () => {
    const v = await actualizarUsuario(db, AUD, { nombre: "Nombre Nuevo", telefono: "+56 2 2222 3333", correo_electronico: "USV-AUD2@rat.local" }, actorSA());
    expect(v).toMatchObject({ nombre: "Nombre Nuevo", telefono: "+56 2 2222 3333", correo_electronico: "usv-aud2@rat.local" });
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: AUD } })).version_sesion).toBe(0);
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "ACTUALIZAR_USUARIO" } });
    expect(a.valor_anterior).toContain("Auditora Test");
    expect(a.valor_nuevo).toContain("Nombre Nuevo");
  });

  it("no permite desactivar la propia cuenta (VALIDACION errors.activo)", async () => {
    const e = await error(actualizarUsuario(db, SA, { activo: false }, actorSA()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("activo");
  });

  it("no cambia el rol de un SUPERADMIN desde aquí (VALIDACION errors.tipo_rol)", async () => {
    const e = await error(actualizarUsuario(db, SA2, { tipo_rol: "AUDITOR" }, actorSA()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("tipo_rol");
  });

  it("no asigna SUPERADMIN a un usuario existente (VALIDACION errors.tipo_rol)", async () => {
    const e = await error(actualizarUsuario(db, AUD, { tipo_rol: "SUPERADMIN" }, actorSA()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("tipo_rol");
  });

  it("correo de otra cuenta → CONFLICTO con errors.correo_electronico", async () => {
    const e = await error(actualizarUsuario(db, AUD, { correo_electronico: "USV-OP@rat.local" }, actorSA()));
    expect(e.codigo).toBe("CONFLICTO");
    expect(e.errores).toHaveProperty("correo_electronico");
  });

  it("usuario inexistente → NO_ENCONTRADO", async () => {
    const e = await error(actualizarUsuario(db, "USV-NO-EXISTE", { nombre: "x" }, actorSA()));
    expect(e.codigo).toBe("NO_ENCONTRADO");
  });

  it("desactivar la última cuenta SUPERADMIN activa → CONFLICTO", async () => {
    // La BD puede traer superadministradores activos de otros tests: se desactivan solo durante este caso.
    const otrosActivos = await db.usuario_administrador.findMany({
      where: { tipo_rol: "SUPERADMIN", activo: true, NOT: { usuario_id: SA } },
      select: { usuario_id: true },
    });
    const ids = otrosActivos.map((u) => u.usuario_id);
    await db.usuario_administrador.updateMany({ where: { usuario_id: { in: ids } }, data: { activo: false } });
    try {
      // El actor es un OPERATIVO: así no se activa la regla de "no te desactives a ti mismo".
      const e = await error(actualizarUsuario(db, SA, { activo: false }, actorOP()));
      expect(e.codigo).toBe("CONFLICTO");
      expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: SA } })).activo).toBe(true);
    } finally {
      await db.usuario_administrador.updateMany({ where: { usuario_id: { in: ids } }, data: { activo: true } });
    }
  });

  it("desactivar un SUPERADMIN cuando hay otro activo sí se permite", async () => {
    await db.usuario_administrador.update({ where: { usuario_id: SA2 }, data: { activo: true } });
    const v = await actualizarUsuario(db, SA2, { activo: false }, actorSA());
    expect(v.activo).toBe(false);
  });

  it("cambio sin diferencias devuelve la cuenta sin auditar", async () => {
    await actualizarUsuario(db, AUD, { nombre: "Auditora Test" }, actorSA());
    expect(await db.auditoria.count()).toBe(0);
  });
});

describe("DPO (mismos permisos de cuentas que el Superadministrador, salvo sobre SUPERADMIN)", () => {
  it("crea cuentas con rol DPO, AUDITOR u OPERATIVO", async () => {
    const v = await crearUsuario(db, datosNuevo("usv-nuevo5@rat.local", { tipo_rol: "DPO" }), actorDPO());
    expect(v.tipo_rol).toBe("DPO");
    expect(await db.auditoria.count({ where: { accion: "CREAR_USUARIO", usuario_id: DPO } })).toBe(1);
  });

  it("cambia el rol de una cuenta OPERATIVO a DPO y la desactiva", async () => {
    const v = await actualizarUsuario(db, OP, { tipo_rol: "DPO" }, actorDPO());
    expect(v.tipo_rol).toBe("DPO");
    const d = await actualizarUsuario(db, OP, { activo: false }, actorDPO());
    expect(d.activo).toBe(false);
  });

  it("no puede desactivar ni cambiar el rol de un SUPERADMIN aunque haya otro activo (CONFLICTO)", async () => {
    await db.usuario_administrador.update({ where: { usuario_id: SA2 }, data: { activo: true } });
    const e1 = await error(actualizarUsuario(db, SA, { activo: false }, actorDPO()));
    const e2 = await error(actualizarUsuario(db, SA2, { activo: false }, actorDPO()));
    const e3 = await error(actualizarUsuario(db, SA2, { tipo_rol: "AUDITOR" }, actorDPO()));
    const e4 = await error(actualizarUsuario(db, SA2, { nombre: "Otro" }, actorDPO()));
    for (const e of [e1, e2, e3, e4]) expect(e.codigo).toBe("CONFLICTO");
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: SA } })).activo).toBe(true);
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: SA2 } })).activo).toBe(true);
    expect(await db.auditoria.count()).toBe(0);
  });

  it("no puede desactivarse a sí mismo (VALIDACION errors.activo)", async () => {
    const e = await error(actualizarUsuario(db, DPO, { activo: false }, actorDPO()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("activo");
  });

  it("no asigna SUPERADMIN (VALIDACION errors.tipo_rol)", async () => {
    const e = await error(actualizarUsuario(db, AUD, { tipo_rol: "SUPERADMIN" }, actorDPO()));
    expect(e.codigo).toBe("VALIDACION");
    expect(e.errores).toHaveProperty("tipo_rol");
  });
});

describe("consultas de usuarios", () => {
  it("listarUsuarios filtra por texto, rol y estado; nunca expone el hash", async () => {
    await db.usuario_administrador.update({ where: { usuario_id: AUD }, data: { activo: false } });
    const soloInactivos = await listarUsuarios(db, { activo: false });
    expect(soloInactivos.map((u) => u.usuario_id)).toContain(AUD);
    expect(soloInactivos.every((u) => !u.activo)).toBe(true);

    const operativos = await listarUsuarios(db, { tipo_rol: "OPERATIVO" });
    expect(operativos.every((u) => u.tipo_rol === "OPERATIVO")).toBe(true);

    const porTexto = await listarUsuarios(db, { q: "auditora test" });
    expect(porTexto.map((u) => u.usuario_id)).toEqual([AUD]);
    expect(JSON.stringify(porTexto)).not.toMatch(/password|password_hash|version_sesion/);
  });

  it("obtenerUsuario devuelve null si no existe y ultimo_acceso en ISO", async () => {
    expect(await obtenerUsuario(db, "USV-NO-EXISTE")).toBeNull();
    await db.usuario_administrador.update({ where: { usuario_id: OP }, data: { ultimo_acceso: new Date("2026-01-02T03:04:05.000Z") } });
    expect((await obtenerUsuario(db, OP))?.ultimo_acceso).toBe("2026-01-02T03:04:05.000Z");
  });

  it("invalidarSesiones (usado por la edición) sube la versión de sesión", async () => {
    await invalidarSesiones(OP);
    expect((await db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: OP } })).version_sesion).toBe(1);
  });
});

describe("desactivar con solicitudes ARCO asignadas", () => {
  it("quita el responsable de sus solicitudes no terminales y lo audita como QUITAR_RESPONSABLE", async () => {
    await db.historial_solicitud_arco.deleteMany();
    await db.solicitud_arco.deleteMany();
    await db.titulares.deleteMany();
    await db.titulares.create({ data: { titulares_id: "TIT-USV", rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" } });
    const { solicitud_arco_id } = await crearSolicitudArco(db, {
      rut: "12345678-5",
      nombre_completo: "Ana Pérez Soto",
      correo_titular: "ana@ejemplo.cl",
      soli_tipo: "Acceso",
      descripcion: "Solicito acceso a mis datos",
      politica_aceptada: true,
    });
    await asignarResponsable(db, solicitud_arco_id, OP, actorSA());
    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } })).responsable_id).toBe(OP);

    await actualizarUsuario(db, OP, { activo: false }, actorSA());

    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id } })).responsable_id).toBeNull();
    expect(await db.auditoria.findFirst({ where: { accion: `QUITAR_RESPONSABLE ${solicitud_arco_id}` } })).toMatchObject({ valor_anterior: OP, valor_nuevo: null });
    const a = await db.auditoria.findFirstOrThrow({ where: { accion: "DESACTIVAR_USUARIO" } });
    expect(a.valor_nuevo).toBe("false");
  });
});
