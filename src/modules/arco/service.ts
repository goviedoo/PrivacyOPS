import { Prisma, type PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { registrarAuditoria } from "../rat/audit";
import { ErrorDominio } from "../rat/errors";
import { ESTADO_ARCO_INICIAL } from "./dominios";
import { calcularFechaLimite, plazoVencido } from "./plazo";
import { normalizarRut } from "./rut";
import { validarSolicitud, type EntradaSolicitud } from "./validacion";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

const MENSAJE_CONFLICTO_RUT = "El RUT ya está registrado con otros datos; contacta al responsable del tratamiento";
const MENSAJE_EN_USO = "La solicitud está siendo manipulada por otro administrador";

// Titular identificado por RUT. Si ya existe, nombre y correo deben coincidir: un formulario público
// no puede cambiar los datos de contacto de un titular conocido solo con su RUT.
async function titularPorRut(tx: Tx, rut: string, nombre: string, correo: string) {
  const existente = await tx.titulares.findUnique({ where: { rut } });
  if (!existente) {
    return tx.titulares.create({
      data: { titulares_id: `TIT-${randomUUID().slice(0, 8)}`, rut, nombre_completo: nombre, correo_titular: correo },
    });
  }
  const coincide =
    existente.nombre_completo.toLowerCase() === nombre.toLowerCase() && existente.correo_titular === correo;
  if (!coincide) throw new ErrorDominio("VALIDACION", "Datos no válidos", { rut: MENSAJE_CONFLICTO_RUT });
  return existente;
}

// HU-02: el titular envía una solicitud. Nace en RECIBIDA con plazo máximo de 30 días desde la creación.
// Sin sesión: no hay usuario que auditar (auditoria.usuario_id es obligatorio; ver SPEC ARCO).
export async function crearSolicitudArco(db: Db, entrada: EntradaSolicitud, ahora: Date = new Date()) {
  const errores = validarSolicitud(entrada);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);

  const rut = normalizarRut(entrada.rut) as string;
  const nombre = (entrada.nombre_completo as string).trim().replace(/\s+/g, " ");
  const correo = (entrada.correo_titular as string).trim().toLowerCase();
  const soliTipo = (entrada.soli_tipo as string).trim();
  const descripcion = (entrada.descripcion as string).trim();

  // Colisiones de id, número de caso o RUT concurrente: se reintenta (3 intentos), como en RAT.
  for (let intento = 1; ; intento++) {
    try {
      const s = await db.$transaction(async (tx) => {
        const titular = await titularPorRut(tx, rut, nombre, correo);
        return tx.solicitud_arco.create({
          data: {
            solicitud_arco_id: `ARCO-${randomUUID().slice(0, 8)}`,
            numero_caso: `ARCO-${ahora.getUTCFullYear()}-${randomUUID().slice(0, 6).toUpperCase()}`,
            titulares_id: titular.titulares_id,
            correo_titular: correo,
            estado_arco_id: ESTADO_ARCO_INICIAL,
            soli_tipo: soliTipo,
            descripcion,
            fecha_hora_creacion: ahora,
            fecha_hora_limite: calcularFechaLimite(ahora),
          },
        });
      });
      return {
        solicitud_arco_id: s.solicitud_arco_id,
        numero_caso: s.numero_caso,
        estado_arco_id: s.estado_arco_id,
        fecha_hora_creacion: s.fecha_hora_creacion,
        fecha_hora_limite: s.fecha_hora_limite,
      };
    } catch (e) {
      if (intento < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

// Toma exclusiva de la solicitud (activo = false -> true). La condición va en el UPDATE para que dos
// administradores no la tomen a la vez. Si ya la tiene el mismo usuario, la operación es idempotente.
export async function tomarSolicitud(db: Db, solicitudId: string, usuarioId: string, ahora: Date = new Date()) {
  return db.$transaction(async (tx) => {
    const r = await tx.solicitud_arco.updateMany({
      where: { solicitud_arco_id: solicitudId, activo: false },
      data: { activo: true, usuario_activo_id: usuarioId },
    });
    const s = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
    if (!s) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
    if (r.count === 0 && s.usuario_activo_id !== usuarioId) throw new ErrorDominio("CONFLICTO", MENSAJE_EN_USO);
    if (r.count === 1) {
      await tx.historial_solicitud_arco.create({ data: { solicitud_arco_id: solicitudId, usuario_id: usuarioId } });
      await registrarAuditoria(tx, { usuarioId, accion: `TOMAR ${solicitudId}` });
    }
    return { ...s, plazo_vencido: plazoVencido(s.fecha_hora_limite, ahora) };
  });
}

// Liberación (activo = true -> false): sólo quien la tomó puede liberarla.
export async function liberarSolicitud(db: Db, solicitudId: string, usuarioId: string) {
  return db.$transaction(async (tx) => {
    const r = await tx.solicitud_arco.updateMany({
      where: { solicitud_arco_id: solicitudId, activo: true, usuario_activo_id: usuarioId },
      data: { activo: false, usuario_activo_id: null },
    });
    if (r.count === 1) {
      await registrarAuditoria(tx, { usuarioId, accion: `LIBERAR ${solicitudId}` });
      return { solicitud_arco_id: solicitudId, activo: false };
    }
    const s = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
    if (!s) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
    throw new ErrorDominio("CONFLICTO", s.activo ? MENSAJE_EN_USO : "La solicitud no está tomada");
  });
}
