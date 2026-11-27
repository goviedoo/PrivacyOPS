import { Prisma, type PrismaClient } from "@prisma/client";
import { hash } from "bcryptjs";
import { randomBytes } from "node:crypto";
import { registrar } from "../../lib/auditoria";
import { invalidarSesiones, type Sesion } from "../../lib/auth";
import { ErrorDominio } from "../rat/errors";
import { normalizarCorreo, validarCorreo } from "../../lib/validacion-comun";
import { escaparLike } from "../../lib/query";
import { ESTADOS_ARCO, siguientesEstados } from "../arco/estados";

// HU-03 / HU-04: cuentas de usuario interno. Lo que llega de la API ya tiene el tipo; aquí se valida el contenido.
export type FiltrosUsuarios = { q?: string; tipo_rol?: "SUPERADMIN" | "DPO" | "AUDITOR" | "OPERATIVO"; activo?: boolean };

export type UsuarioVista = {
  usuario_id: string;
  nombre: string;
  correo_electronico: string;
  telefono: string | null;
  tipo_rol: string;
  activo: boolean;
  ultimo_acceso: string | null;
};

// Roles que se asignan desde el formulario (HU-03 criterio 2). SUPERADMIN se aprovisiona aparte.
export const ROLES_ASIGNABLES = ["DPO", "AUDITOR", "OPERATIVO"] as const;

const NOMBRE_MAX = 120;
const TELEFONO_MAX = 30;
const PASSWORD_MIN = 12;
// bcrypt solo usa los primeros 72 bytes: un límite mayor truncaría la contraseña sin avisar.
const PASSWORD_MAX_BYTES = 72;
const COSTE_BCRYPT = 12; // igual que scripts/seed-admin.ts
const TELEFONO = /^[0-9+ ]+$/;

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

export type DatosNuevoUsuario = {
  nombre: string;
  correo_electronico: string;
  telefono?: string | null;
  tipo_rol: string;
  password: string;
};

export type CambiosUsuario = Partial<{
  nombre: string;
  correo_electronico: string;
  telefono: string | null;
  tipo_rol: string;
  activo: boolean;
}>;

const SELECCION = {
  usuario_id: true,
  nombre: true,
  correo_electronico: true,
  telefono: true,
  tipo_rol: true,
  activo: true,
  ultimo_acceso: true,
} as const;

type Fila = Prisma.usuario_administradorGetPayload<{ select: typeof SELECCION }>;

// Nunca sale password_hash ni version_sesion: la vista se arma campo a campo.
const aVista = (u: Fila): UsuarioVista => ({
  usuario_id: u.usuario_id,
  nombre: u.nombre,
  correo_electronico: u.correo_electronico,
  telefono: u.telefono,
  tipo_rol: u.tipo_rol,
  activo: u.activo,
  ultimo_acceso: u.ultimo_acceso ? u.ultimo_acceso.toISOString() : null,
});

// Devuelve el mensaje de error del nombre, o null si es válido.
function errorNombre(nombre: string): string | null {
  if (!nombre) return "Obligatorio";
  if (nombre.length > NOMBRE_MAX) return `Máximo ${NOMBRE_MAX} caracteres`;
  return null;
}

// Teléfono opcional: null o vacío = sin teléfono. Devuelve { valor } normalizado o { error }.
function revisarTelefono(t: string | null | undefined): { valor: string | null; error?: string } {
  const limpio = typeof t === "string" ? t.trim() : "";
  if (!limpio) return { valor: null };
  if (limpio.length > TELEFONO_MAX || !TELEFONO.test(limpio)) return { valor: null, error: "Solo dígitos, + y espacios (máximo 30)" };
  return { valor: limpio };
}

// Política de contraseña (HU-03 criterio 5): mínimo 12, al menos una letra y un número.
function errorPassword(p: string): string | null {
  if (p.length < PASSWORD_MIN) return `Mínimo ${PASSWORD_MIN} caracteres`;
  if (Buffer.byteLength(p, "utf8") > PASSWORD_MAX_BYTES) return `Máximo ${PASSWORD_MAX_BYTES} bytes`;
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return "Debe incluir al menos una letra y un número";
  return null;
}

const errorRolAsignable = "Solo se asignan los roles DPO, Auditor u Operativo";

// Consulta de cuentas. q busca en nombre y correo; los filtros son igualdades parametrizadas.
export async function listarUsuarios(db: Db, f: FiltrosUsuarios): Promise<UsuarioVista[]> {
  const where: Prisma.usuario_administradorWhereInput = {};
  const q = f.q?.trim();
  if (q) {
    // q se busca literal: los comodines de LIKE del texto (% _ \) no cambian el resultado.
    const patron = escaparLike(q);
    where.OR = [{ nombre: { contains: patron } }, { correo_electronico: { contains: patron } }];
  }
  if (f.tipo_rol) where.tipo_rol = f.tipo_rol;
  if (f.activo !== undefined) where.activo = f.activo;
  const filas = await db.usuario_administrador.findMany({ where, select: SELECCION, orderBy: { correo_electronico: "asc" } });
  return filas.map(aVista);
}

export async function obtenerUsuario(db: Db, id: string): Promise<UsuarioVista | null> {
  const u = await db.usuario_administrador.findUnique({ where: { usuario_id: id }, select: SELECCION });
  return u ? aVista(u) : null;
}

// Un correo ya registrado es CONFLICTO (409); lo ve solo SUPERADMIN, así que no es enumeración pública.
async function errorCorreoEnUso(tx: Tx, correo: string, excluirId?: string): Promise<ErrorDominio | null> {
  const otro = await tx.usuario_administrador.findUnique({ where: { correo_electronico: correo }, select: { usuario_id: true } });
  if (otro && otro.usuario_id !== excluirId) {
    return new ErrorDominio("CONFLICTO", "Ya existe una cuenta con ese correo", { correo_electronico: "Este correo ya está registrado" });
  }
  return null;
}

// HU-03: crea una cuenta activa con rol AUDITOR u OPERATIVO. Audita CREAR_USUARIO sin contraseña.
export async function crearUsuario(db: Db, datos: DatosNuevoUsuario, actor: Sesion): Promise<UsuarioVista> {
  const nombre = datos.nombre.trim();
  const correo = normalizarCorreo(datos.correo_electronico);
  const tel = revisarTelefono(datos.telefono);
  const errores: Record<string, string> = {};

  const errNombre = errorNombre(nombre);
  if (errNombre) errores.nombre = errNombre;
  const errCorreo = validarCorreo(correo);
  if (errCorreo) errores.correo_electronico = errCorreo;
  if (tel.error) errores.telefono = tel.error;
  if (!(ROLES_ASIGNABLES as readonly string[]).includes(datos.tipo_rol)) errores.tipo_rol = errorRolAsignable;
  const errPass = errorPassword(datos.password);
  if (errPass) errores.password = errPass;
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);

  const passwordHash = await hash(datos.password, COSTE_BCRYPT);
  const usuarioId = `USR-${randomBytes(10).toString("hex")}`;

  try {
    return await db.$transaction(async (tx) => {
      const duplicado = await errorCorreoEnUso(tx, correo);
      if (duplicado) throw duplicado;
      const creado = await tx.usuario_administrador.create({
        data: {
          usuario_id: usuarioId,
          nombre,
          correo_electronico: correo,
          telefono: tel.valor,
          tipo_rol: datos.tipo_rol,
          password_hash: passwordHash,
          activo: true,
          version_sesion: 0,
        },
        select: SELECCION,
      });
      const vista = aVista(creado);
      await registrar(
        {
          usuarioId: actor.usuarioId,
          accion: "CREAR_USUARIO",
          entidad: "usuario",
          entidadId: usuarioId,
          valorNuevo: JSON.stringify(vista),
        },
        tx,
      );
      return vista;
    });
  } catch (e) {
    // Carrera entre la comprobación y el INSERT: la restricción UNIQUE de la BD también da CONFLICTO.
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      throw new ErrorDominio("CONFLICTO", "Ya existe una cuenta con ese correo", { correo_electronico: "Este correo ya está registrado" });
    }
    throw e;
  }
}

// HU-04: edición parcial. Reglas: rol solo entre los asignables (DPO, AUDITOR y OPERATIVO); no puedes desactivarte; siempre debe quedar
// un SUPERADMIN activo. Desactivar o cambiar el rol invalida las sesiones del usuario.
export async function actualizarUsuario(db: Db, id: string, cambios: CambiosUsuario, actor: Sesion): Promise<UsuarioVista> {
  return db.$transaction(async (tx) => {
    const actual = await tx.usuario_administrador.findUnique({ where: { usuario_id: id }, select: SELECCION });
    if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "Usuario no encontrado");
    // Solo un SUPERADMIN gestiona cuentas SUPERADMIN: el DPO tiene cuentas · gestionar, pero no sobre ellas.
    if (actual.tipo_rol === "SUPERADMIN" && actor.rol !== "SUPERADMIN") {
      throw new ErrorDominio("CONFLICTO", "Solo un Superadministrador puede modificar una cuenta Superadministrador");
    }

    const errores: Record<string, string> = {};
    const nuevo: Prisma.usuario_administradorUncheckedUpdateInput = {};
    const antes: Record<string, unknown> = {};

    if (cambios.nombre !== undefined) {
      const nombre = cambios.nombre.trim();
      const err = errorNombre(nombre);
      if (err) errores.nombre = err;
      else if (nombre !== actual.nombre) { nuevo.nombre = nombre; antes.nombre = actual.nombre; }
    }

    if (cambios.correo_electronico !== undefined) {
      const correo = normalizarCorreo(cambios.correo_electronico);
      const err = validarCorreo(correo);
      if (err) errores.correo_electronico = err;
      else if (correo !== actual.correo_electronico) {
        const duplicado = await errorCorreoEnUso(tx, correo, id);
        if (duplicado) throw duplicado;
        nuevo.correo_electronico = correo;
        antes.correo_electronico = actual.correo_electronico;
      }
    }

    if (cambios.telefono !== undefined) {
      const tel = revisarTelefono(cambios.telefono);
      if (tel.error) errores.telefono = tel.error;
      else if (tel.valor !== actual.telefono) { nuevo.telefono = tel.valor; antes.telefono = actual.telefono; }
    }

    // Enviar el rol que ya tiene no es un cambio (tampoco para un SUPERADMIN).
    const cambiaRol = cambios.tipo_rol !== undefined && cambios.tipo_rol !== actual.tipo_rol;
    if (cambiaRol) {
      if (actual.tipo_rol === "SUPERADMIN") {
        // Degradar la última cuenta SUPERADMIN activa es un conflicto de estado (409); cualquier otro intento es 422.
        if (actual.activo && (await otrosSuperadminActivos(tx, id)) === 0) {
          throw new ErrorDominio("CONFLICTO", "Debe existir al menos una cuenta Superadministrador activa");
        }
        errores.tipo_rol = "El rol de un Superadministrador no se cambia desde aquí";
      } else if (!(ROLES_ASIGNABLES as readonly string[]).includes(cambios.tipo_rol!)) {
        errores.tipo_rol = errorRolAsignable;
      } else {
        nuevo.tipo_rol = cambios.tipo_rol;
        antes.tipo_rol = actual.tipo_rol;
      }
    }

    if (cambios.activo !== undefined && cambios.activo !== actual.activo) {
      if (!cambios.activo) {
        if (id === actor.usuarioId) errores.activo = "No puedes desactivar tu propia cuenta";
        else if (actual.tipo_rol === "SUPERADMIN" && (await otrosSuperadminActivos(tx, id)) === 0) {
          throw new ErrorDominio("CONFLICTO", "Debe existir al menos una cuenta Superadministrador activa");
        }
      }
      if (!errores.activo) { nuevo.activo = cambios.activo; antes.activo = actual.activo; }
    }

    if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
    if (Object.keys(nuevo).length === 0) return aVista(actual);

    const actualizado = await tx.usuario_administrador.update({ where: { usuario_id: id }, data: nuevo, select: SELECCION });

    // Responsable ARCO+: solo un operativo puede serlo (asignarResponsable). Desactivar o cambiar a otro rol lo quita.
    if (nuevo.activo === false || ("tipo_rol" in nuevo && nuevo.tipo_rol !== "OPERATIVO")) await quitarResponsableDe(tx, id, actor);

    // Auditoría: un registro por tipo de cambio, con valor anterior y nuevo (sin contraseñas ni tokens).
    const base = { usuarioId: actor.usuarioId, entidad: "usuario", entidadId: id };
    if ("tipo_rol" in nuevo) {
      await registrar({ ...base, accion: "CAMBIAR_ROL", valorAnterior: String(antes.tipo_rol), valorNuevo: String(nuevo.tipo_rol) }, tx);
    }
    if ("activo" in nuevo) {
      // H: al desactivar, las solicitudes ARCO que la cuenta tenía tomadas quedan libres; se registra como parte de DESACTIVAR_USUARIO.
      const liberadas = nuevo.activo === false ? await liberarSolicitudesDe(tx, id) : [];
      const detalle = liberadas.length ? `; solicitudes ARCO liberadas: ${liberadas.join(", ")}` : "";
      await registrar(
        {
          ...base,
          accion: nuevo.activo ? "ACTIVAR_USUARIO" : "DESACTIVAR_USUARIO",
          valorAnterior: String(antes.activo),
          valorNuevo: `${String(nuevo.activo)}${detalle}`,
        },
        tx,
      );
    }
    const datosGenerales = Object.keys(nuevo).filter((k) => k !== "tipo_rol" && k !== "activo");
    if (datosGenerales.length) {
      const pick = (o: Record<string, unknown>) => Object.fromEntries(datosGenerales.map((k) => [k, o[k]]));
      await registrar(
        { ...base, accion: "ACTUALIZAR_USUARIO", valorAnterior: JSON.stringify(pick(antes)), valorNuevo: JSON.stringify(pick(nuevo as Record<string, unknown>)) },
        tx,
      );
    }

    // HU-04 criterios 4 y 6: desactivar o cambiar el rol invalida sesiones; la vista nueva se verá al volver a entrar.
    if (cambiaRol || nuevo.activo === false) await invalidarSesiones(id, tx);

    return aVista(actualizado);
  });
}

// H: libera (activo = false, usuario_activo_id = null) las solicitudes ARCO tomadas por `usuarioId`.
// Va dentro de la transacción de desactivación. Devuelve los ids liberados.
async function liberarSolicitudesDe(tx: Tx, usuarioId: string): Promise<string[]> {
  const tomadas = await tx.solicitud_arco.findMany({ where: { usuario_activo_id: usuarioId }, select: { solicitud_arco_id: true } });
  if (tomadas.length === 0) return [];
  await tx.solicitud_arco.updateMany({
    where: { usuario_activo_id: usuarioId },
    data: { activo: false, usuario_activo_id: null },
  });
  return tomadas.map((t) => t.solicitud_arco_id);
}

const ESTADOS_NO_TERMINALES = ESTADOS_ARCO.filter((e) => siguientesEstados(e).length > 0);

// Quita (responsable_id = null) al usuario de sus solicitudes ARCO no terminales, dentro de la transacción de
// actualizarUsuario. Cada una queda auditada como QUITAR_RESPONSABLE, igual que en asignarResponsable.
async function quitarResponsableDe(tx: Tx, usuarioId: string, actor: Sesion): Promise<void> {
  const asignadas = await tx.solicitud_arco.findMany({
    where: { responsable_id: usuarioId, estado_arco_id: { in: ESTADOS_NO_TERMINALES } },
    select: { solicitud_arco_id: true },
  });
  for (const { solicitud_arco_id: solicitudId } of asignadas) {
    // CAS sobre el responsable: si otra petición lo cambió entre la lectura y la escritura, no se audita.
    const r = await tx.solicitud_arco.updateMany({ where: { solicitud_arco_id: solicitudId, responsable_id: usuarioId }, data: { responsable_id: null } });
    if (r.count === 1) {
      await registrar(
        { usuarioId: actor.usuarioId, accion: `QUITAR_RESPONSABLE ${solicitudId}`, entidad: "arco", entidadId: solicitudId, valorAnterior: usuarioId, valorNuevo: null },
        tx,
      );
    }
  }
}

// Cuántas cuentas SUPERADMIN activas hay aparte de `id`. Bloquea las filas SUPERADMIN (FOR UPDATE, en orden fijo)
// para que dos desactivaciones simultáneas no dejen el sistema sin ningún SUPERADMIN activo.
async function otrosSuperadminActivos(tx: Tx, id: string): Promise<number> {
  const filas = await tx.$queryRaw<{ usuario_id: string; activo: number | boolean }[]>`
    SELECT usuario_id, activo FROM usuario_administrador WHERE tipo_rol = 'SUPERADMIN' ORDER BY usuario_id FOR UPDATE`;
  return filas.filter((f) => f.usuario_id !== id && Boolean(f.activo)).length;
}
