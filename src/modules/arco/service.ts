import { Prisma, type PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { recortarTextoAuditoria, registrar, valorAuditoria } from "../../lib/auditoria";
import { ENTIDAD_POR_MODULO } from "../usuarios/matriz";
import { ErrorDominio } from "../rat/errors";
import { ESTADO_ARCO_INICIAL, INACTIVIDAD_TOMA_MIN } from "./dominios";
import { ESTADOS_CON_JUSTIFICATIVO, puedeTransicionar, siguientesEstados, type EstadoArco } from "./estados";

const ESTADO_ARCO_TEXTO: Record<string, string> = { CERRADA: "cerrada", RECHAZADA: "rechazada" };
import { calcularFechaLimite, plazoVencidoSolicitud } from "./plazo";
import { normalizarRut } from "./rut";
import { validarSolicitud, type EntradaSolicitud } from "./validacion";
import { normalizarCorreo } from "../../lib/validacion-comun";
import { claveDiaSantiago } from "../../lib/fecha";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;

// Tope del justificativo al cambiar de estado (mismo límite que la descripción de la solicitud).
const JUSTIFICATIVO_MAX_CARACTERES = 5000;

// Entidad con la que ARCO+ se guarda en auditoria.entidad: el filtro por módulo la usa (HU-34).
const ENTIDAD_ARCO = ENTIDAD_POR_MODULO.arco;

const MENSAJE_EN_USO = "La solicitud está siendo manipulada por otro administrador";

// HU-06 (acreditación implícita): el titular debe existir previamente en el sistema y el nombre y el correo
// enviados deben coincidir con los registrados. Si no se cumple, la solicitud no se crea y el error es el mismo
// para RUT desconocido y para datos que no coinciden: así el formulario no revela qué RUT está registrado.
export const MENSAJE_NO_VERIFICADO = "No fue posible verificar los datos ingresados. Revísalos e inténtalo nuevamente.";

const normalizarTexto = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ").toLocaleLowerCase("es");

async function titularVerificado(tx: Tx, rut: string, nombre: string, correo: string) {
  const titular = await tx.titulares.findUnique({ where: { rut } });
  const coincide =
    titular !== null &&
    normalizarTexto(titular.nombre_completo) === normalizarTexto(nombre) &&
    normalizarTexto(titular.correo_titular) === normalizarTexto(correo);
  if (!coincide) throw new ErrorDominio("NO_VERIFICADO", MENSAJE_NO_VERIFICADO);
  return titular;
}

// HU-02: el titular envía una solicitud. Nace en RECIBIDA con plazo máximo de PLAZO_ARCO_DIAS (30 por defecto) desde la creación.
// Sin sesión: no hay usuario que auditar (auditoria.usuario_id es obligatorio; ver SPEC ARCO).
export async function crearSolicitudArco(db: Db, entrada: EntradaSolicitud, ahora: Date = new Date()) {
  const errores = validarSolicitud(entrada);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);

  const rut = normalizarRut(entrada.rut) as string;
  const nombre = (entrada.nombre_completo as string).trim().replace(/\s+/g, " ");
  const correo = normalizarCorreo(entrada.correo_titular as string);
  const soliTipo = (entrada.soli_tipo as string).trim();
  const descripcion = (entrada.descripcion as string).trim();

  // Colisiones de id, número de caso o RUT concurrente: se reintenta (3 intentos), como en RAT.
  for (let intento = 1; ; intento++) {
    try {
      const s = await db.$transaction(async (tx) => {
        const titular = await titularVerificado(tx, rut, nombre, correo);
        return tx.solicitud_arco.create({
          data: {
            solicitud_arco_id: `ARCO-${randomUUID().slice(0, 8)}`,
            numero_caso: `ARCO-${claveDiaSantiago(ahora).slice(0, 4)}-${randomUUID().slice(0, 6).toUpperCase()}`,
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
    const previa = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
    if (!previa) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
    if (siguientesEstados(previa.estado_arco_id).length === 0 && !previa.activo) {
      throw new ErrorDominio("CONFLICTO", `La solicitud está ${ESTADO_ARCO_TEXTO[previa.estado_arco_id] ?? previa.estado_arco_id.toLowerCase()} y no se puede tomar`);
    }
    let r = await tx.solicitud_arco.updateMany({
      where: { solicitud_arco_id: solicitudId, activo: false },
      data: { activo: true, usuario_activo_id: usuarioId },
    });
    let relevo: string | null = null;
    if (r.count === 0) {
      const actual = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
      if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
      if (actual.usuario_activo_id === usuarioId) {
        return { ...actual, plazo_vencido: plazoVencidoSolicitud(actual, ahora) };
      }
      // Toma inactiva: el administrador que la tenía no ha actuado en INACTIVIDAD_TOMA_MIN minutos.
      const ultima = await tx.historial_solicitud_arco.findFirst({
        where: { solicitud_arco_id: solicitudId },
        orderBy: { fecha_hora: "desc" },
      });
      const inactiva = !ultima || ultima.fecha_hora.getTime() < ahora.getTime() - INACTIVIDAD_TOMA_MIN * 60_000;
      if (!actual.activo || !inactiva || !actual.usuario_activo_id) throw new ErrorDominio("CONFLICTO", MENSAJE_EN_USO);
      // Relevo condicionado al titular anterior: si otro lo tomó antes, esta escritura no cuenta.
      r = await tx.solicitud_arco.updateMany({
        where: { solicitud_arco_id: solicitudId, activo: true, usuario_activo_id: actual.usuario_activo_id },
        data: { usuario_activo_id: usuarioId },
      });
      if (r.count === 0) throw new ErrorDominio("CONFLICTO", MENSAJE_EN_USO);
      relevo = actual.usuario_activo_id;
    }
    const s = await tx.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: solicitudId } });
    await tx.historial_solicitud_arco.create({ data: { solicitud_arco_id: solicitudId, usuario_id: usuarioId } });
    await registrar({
      usuarioId,
      accion: relevo ? `TOMAR ${solicitudId} (relevo por inactividad de ${relevo})` : `TOMAR ${solicitudId}`,
      entidad: ENTIDAD_ARCO,
      entidadId: solicitudId,
    }, tx);
    return { ...s, plazo_vencido: plazoVencidoSolicitud(s, ahora) };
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
      await registrar({ usuarioId, accion: `LIBERAR ${solicitudId}`, entidad: ENTIDAD_ARCO, entidadId: solicitudId }, tx);
      return { solicitud_arco_id: solicitudId, activo: false };
    }
    const s = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
    if (!s) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
    throw new ErrorDominio("CONFLICTO", s.activo ? MENSAJE_EN_USO : "La solicitud no está tomada");
  });
}

// Cambio de estado: sólo quien tiene la solicitud tomada (activo) puede cambiarla.
// Valida la transición (estados.ts) y el justificativo para Cerrada/Rechazada.
// `desde`: el estado que la persona tenía en pantalla. Si la solicitud ya no está en ese estado (otra pestaña o
// alguien con la misma cuenta la cambió), se rechaza con 409 en vez de aplicar una decisión tomada sobre datos viejos.
export async function cambiarEstadoArco(
  db: Db,
  solicitudId: string,
  a: string,
  justificativo: string | null,
  usuarioId: string,
  desde: string | null = null,
) {
  return db.$transaction(async (tx) => {
    const s = await tx.solicitud_arco.findUnique({ where: { solicitud_arco_id: solicitudId } });
    if (!s) throw new ErrorDominio("NO_ENCONTRADO", "Solicitud no encontrada");
    if (!s.activo || s.usuario_activo_id !== usuarioId) {
      throw new ErrorDominio("CONFLICTO", "Debes tomar la solicitud antes de cambiar su estado");
    }
    if (desde !== null && desde !== s.estado_arco_id) {
      throw new ErrorDominio("CONFLICTO", "La solicitud cambió mientras la revisabas. Revisa su estado actual antes de continuar.");
    }
    if (!puedeTransicionar(s.estado_arco_id, a)) {
      throw new ErrorDominio("CONFLICTO", `No se puede pasar de ${s.estado_arco_id} a ${a}`);
    }
    const texto = justificativo?.trim() || null;
    if (ESTADOS_CON_JUSTIFICATIVO.includes(a as EstadoArco) && !texto) {
      throw new ErrorDominio("VALIDACION", "Datos no válidos", { justificativo: "Obligatorio para este estado" });
    }
    if (texto && texto.length > JUSTIFICATIVO_MAX_CARACTERES) {
      throw new ErrorDominio("VALIDACION", "Datos no válidos", { justificativo: "Máximo 5000 caracteres" });
    }
    // Un estado terminal (sin transiciones posteriores) libera la solicitud: no debe quedar "En gestión".
    const terminal = siguientesEstados(a).length === 0;
    // G: el UPDATE solo aplica si el estado sigue siendo el leído (y la toma sigue siendo de quien llama).
    // Si otra petición cambió la solicitud entre la lectura y la escritura, count es 0 y hay conflicto (409).
    const r = await tx.solicitud_arco.updateMany({
      where: { solicitud_arco_id: solicitudId, estado_arco_id: s.estado_arco_id, activo: true, usuario_activo_id: usuarioId },
      data: {
        estado_arco_id: a,
        justificativo: texto ?? s.justificativo,
        ...(terminal && { activo: false, usuario_activo_id: null }),
      },
    });
    if (r.count === 0) throw new ErrorDominio("CONFLICTO", "La solicitud cambió; recarga la página");
    const actualizada = await tx.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: solicitudId } });
    await tx.historial_solicitud_arco.create({ data: { solicitud_arco_id: solicitudId, usuario_id: usuarioId } });
    // DB-01: el motivo (justificativo nuevo) va en la auditoría, recortado a 500 caracteres (con "…").
    // valor_anterior / valor_nuevo: JSON {"estado_arco_id": ...}; el nuevo añade "justificativo" (mismo recorte) si lo hay.
    const motivo = texto ? recortarTextoAuditoria(texto) : "";
    const detalle = motivo ? `: ${motivo}` : "";
    await registrar({
      usuarioId,
      accion: `ESTADO ${solicitudId} ${s.estado_arco_id} -> ${a}${detalle}`,
      entidad: ENTIDAD_ARCO,
      entidadId: solicitudId,
      valorAnterior: valorAuditoria({ estado_arco_id: s.estado_arco_id }),
      valorNuevo: valorAuditoria({ estado_arco_id: a, justificativo: motivo || undefined }),
    }, tx);
    if (terminal) {
      await registrar({ usuarioId, accion: `LIBERAR ${solicitudId}`, entidad: ENTIDAD_ARCO, entidadId: solicitudId }, tx);
    }
    return actualizada;
  });
}
