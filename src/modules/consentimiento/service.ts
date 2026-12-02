import { createHash, randomUUID } from "node:crypto";
import type { PrismaClient } from "@prisma/client";
import { registrar, valorAuditoria } from "../../lib/auditoria";
import { normalizarCorreo, validarCorreo } from "../../lib/validacion-comun";
import { normalizarRut, rutValido } from "../arco/rut";
import { ESTADO } from "../rat/dominios";
import { ErrorDominio } from "../rat/errors";

type Db = PrismaClient;

// Consentimiento de un titular para un RAT cuya base de licitud es el consentimiento.
// PENDIENTE -> OTORGADO | RECHAZADO (respuesta única); OTORGADO -> REVOCADO. RECHAZADO y REVOCADO son finales:
// para volver a pedirlo, el administrador crea una invitación nueva (queda el historial).
export const ESTADO_CONSENTIMIENTO = {
  PENDIENTE: "PENDIENTE",
  OTORGADO: "OTORGADO",
  RECHAZADO: "RECHAZADO",
  REVOCADO: "REVOCADO",
} as const;
export type EstadoConsentimiento = (typeof ESTADO_CONSENTIMIENTO)[keyof typeof ESTADO_CONSENTIMIENTO];

export const BASES_CON_CONSENTIMIENTO = ["CONSENTIMIENTO", "CONSENTIMIENTO_SENSIBLE"];
const ENTIDAD = "rat";
const CANAL_WEB = "web";
const MOTIVO_MAX = 500;
const NOMBRE_MAX = 200;

// Mismo mensaje para RUT desconocido, correo que no coincide o solicitud ajena: no revela qué RUT está registrado.
export const MENSAJE_NO_ENCONTRADO = "No encontramos solicitudes para esos datos. Revisa tu RUT y correo e inténtalo nuevamente.";

const normalizarTexto = (s: string) => s.normalize("NFC").trim().replace(/\s+/g, " ");
const comparable = (s: string) => normalizarTexto(s).toLocaleLowerCase("es");
const texto = (v: unknown) => (typeof v === "string" ? v : "");

// Término que el titular lee y acepta: la actividad, la finalidad y los datos del RAT en el momento de invitar.
// Se guarda en la fila (con su hash) para que el registro pruebe qué texto aceptó, aunque el RAT cambie después.
function terminoDe(rat: { actividad_tratamiento: string; finalidad_especifica: string | null; descripcion: string }, datos: DatosRat) {
  const finalidad = rat.finalidad_especifica?.trim() || rat.descripcion.trim();
  const lista = datos.categorias.length ? ` Datos que se usarán: ${datos.categorias.map((d) => d.nombre).join("; ")}.` : "";
  const detalle = datos.detalle ? ` Detalle: ${datos.detalle}.` : "";
  return `Autorizo el tratamiento de mis datos personales para «${rat.actividad_tratamiento}»: ${finalidad}.${lista}${detalle} Puedo retirar esta autorización en cualquier momento, sin costo.`;
}
const hash = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

// Datos del RAT que se muestran al titular. El formulario del RAT guarda el dato más sensible (categoria_dato_max_id,
// obligatorio) y un detalle en texto; tratamiento_categoria_dato hoy no lo llena el RAT, pero si tiene filas se suman.
const RELACIONES_DATOS = {
  cat_categoria_dato: { select: { cat_categoria_dato_id: true, nombre: true, tipo: true } },
  tratamiento_categoria_dato: {
    select: { cat_categoria_dato: { select: { cat_categoria_dato_id: true, nombre: true, tipo: true } } },
    orderBy: { cat_categoria_dato_id: "asc" as const },
  },
};
type CategoriaDato = { cat_categoria_dato_id: string; nombre: string; tipo: string };
type FilaDatos = { categorias_datos_detalle: string | null; cat_categoria_dato: CategoriaDato; tratamiento_categoria_dato: { cat_categoria_dato: CategoriaDato }[] };
type DatosRat = { categorias: { nombre: string; sensible: boolean; tipo: string }[]; detalle: string | null };

function datosDe(t: FilaDatos): DatosRat {
  const vistas = new Map<string, CategoriaDato>();
  for (const c of [t.cat_categoria_dato, ...t.tratamiento_categoria_dato.map((x) => x.cat_categoria_dato)]) vistas.set(c.cat_categoria_dato_id, c);
  return {
    categorias: [...vistas.values()].map((c) => ({ nombre: c.nombre, sensible: c.tipo === "Sensible", tipo: c.tipo })),
    detalle: t.categorias_datos_detalle?.trim() || null,
  };
}

// Administrador: invita a un titular a consentir un RAT con base de consentimiento. Reutiliza el titular si el RUT
// ya está registrado (nombre y correo deben coincidir: el titular se identifica después con ese correo).
export async function invitarTitular(db: Db, ratId: string, entrada: Record<string, unknown>, usuarioId: string) {
  const errores: Record<string, string> = {};
  if (!rutValido(entrada.rut)) errores.rut = "RUT no válido: revisa el dígito verificador";
  const nombre = normalizarTexto(texto(entrada.nombre_completo));
  if (nombre.length < 3) errores.nombre_completo = "Ingresa el nombre completo";
  else if (nombre.length > NOMBRE_MAX) errores.nombre_completo = `Máximo ${NOMBRE_MAX} caracteres`;
  const errCorreo = validarCorreo(entrada.correo_titular);
  if (errCorreo) errores.correo_titular = errCorreo;
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
  const rut = normalizarRut(entrada.rut) as string;
  const correo = normalizarCorreo(entrada.correo_titular as string);

  const rat = await db.tratamiento.findUnique({ where: { tratamiento_id: ratId }, include: RELACIONES_DATOS });
  if (!rat) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  if (!BASES_CON_CONSENTIMIENTO.includes(rat.cat_base_licitud_id)) {
    throw new ErrorDominio("CONFLICTO", "La base de licitud de este RAT no es el consentimiento");
  }
  if (rat.estado_registro === ESTADO.DADO_DE_BAJA) throw new ErrorDominio("CONFLICTO", "El RAT está dado de baja");
  const termino = terminoDe(rat, datosDe(rat));

  return db.$transaction(async (tx) => {
    let titular = await tx.titulares.findUnique({ where: { rut } });
    if (titular && (comparable(titular.nombre_completo) !== comparable(nombre) || comparable(titular.correo_titular) !== correo)) {
      throw new ErrorDominio("VALIDACION", "Datos no válidos", {
        rut: "Este RUT ya está registrado con otro nombre o correo. Revisa los datos del titular.",
      });
    }
    titular ??= await tx.titulares.create({
      data: { titulares_id: `TIT-${randomUUID().slice(0, 12)}`, rut, nombre_completo: nombre, correo_titular: correo },
    });
    // shortcut: comprobar y luego insertar; dos invitaciones simultáneas al mismo titular podrían crear dos filas.
    // Con pocos administradores es improbable; si molesta, un índice único sobre una columna generada lo cierra.
    const vigente = await tx.consentimiento.findFirst({
      where: { titulares_id: titular.titulares_id, tratamiento_id: ratId, estado: { in: [ESTADO_CONSENTIMIENTO.PENDIENTE, ESTADO_CONSENTIMIENTO.OTORGADO] } },
    });
    if (vigente) throw new ErrorDominio("CONFLICTO", "Este titular ya tiene una solicitud pendiente u otorgada para este RAT");
    const huella = hash(termino);
    const c = await tx.consentimiento.create({
      data: {
        consentimiento_id: `CON-${randomUUID().replace(/-/g, "").slice(0, 24)}`, // varchar(30)
        titulares_id: titular.titulares_id,
        tratamiento_id: ratId,
        estado: ESTADO_CONSENTIMIENTO.PENDIENTE,
        termino_consentimiento: termino,
        version_termino: huella.slice(0, 12),
        hash_integridad: huella,
      },
    });
    await registrar({
      usuarioId,
      accion: `INVITAR_CONSENTIMIENTO ${ratId}: ${c.consentimiento_id}`,
      entidad: ENTIDAD,
      entidadId: ratId,
      valorNuevo: valorAuditoria({ consentimiento_id: c.consentimiento_id, titulares_id: titular.titulares_id, estado: c.estado }),
    }, tx);
    return { consentimiento_id: c.consentimiento_id, estado: c.estado, fecha_solicitud: c.fecha_solicitud };
  });
}

// Panel: consentimientos de un RAT, del más reciente al más antiguo.
export async function listarConsentimientosRat(db: Db, ratId: string) {
  const filas = await db.consentimiento.findMany({
    where: { tratamiento_id: ratId },
    orderBy: { fecha_solicitud: "desc" },
    include: { titulares: { select: { rut: true, nombre_completo: true, correo_titular: true } } },
  });
  return filas.map((c) => ({
    id: c.consentimiento_id,
    estado: c.estado as EstadoConsentimiento,
    rut: c.titulares.rut,
    nombre: c.titulares.nombre_completo,
    correo: c.titulares.correo_titular,
    fechaSolicitud: c.fecha_solicitud,
    fechaAceptado: c.fecha_aceptado,
    fechaRechazo: c.fecha_rechazo,
    fechaRevocacion: c.fecha_revocacion,
    motivoRevocacion: c.motivo_revocacion,
    versionTermino: c.version_termino,
  }));
}

// Titular: el RUT y el correo deben coincidir con el titular registrado. Devuelve null si no coinciden.
// shortcut: RUT + correo identifica al titular en esta fase (no hay servidor de correo); quien conozca ambos datos
// de otra persona puede responder por ella. Cambiar a un enlace con token por solicitud cuando haya envío de correo.
async function titularVerificado(db: Db, rutEntrada: unknown, correoEntrada: unknown) {
  const rut = normalizarRut(rutEntrada);
  if (!rut || !rutValido(rut) || validarCorreo(correoEntrada)) return null;
  const titular = await db.titulares.findUnique({ where: { rut } });
  return titular && comparable(titular.correo_titular) === normalizarCorreo(correoEntrada as string) ? titular : null;
}

function validarIdentificacion(entrada: Record<string, unknown>) {
  const errores: Record<string, string> = {};
  if (!rutValido(entrada.rut)) errores.rut = "RUT no válido: revisa el dígito verificador";
  const errCorreo = validarCorreo(entrada.correo);
  if (errCorreo) errores.correo = errCorreo;
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
}

// Titular: sus solicitudes de todos los RAT, con los datos que usará cada tratamiento (los sensibles se marcan).
export async function buscarConsentimientos(db: Db, entrada: Record<string, unknown>) {
  validarIdentificacion(entrada);
  const titular = await titularVerificado(db, entrada.rut, entrada.correo);
  if (!titular) throw new ErrorDominio("NO_VERIFICADO", MENSAJE_NO_ENCONTRADO);
  const filas = await db.consentimiento.findMany({
    where: { titulares_id: titular.titulares_id },
    orderBy: { fecha_solicitud: "desc" },
    include: {
      tratamiento: {
        select: { actividad_tratamiento: true, categorias_datos_detalle: true, ...RELACIONES_DATOS },
      },
    },
  });
  if (!filas.length) throw new ErrorDominio("NO_VERIFICADO", MENSAJE_NO_ENCONTRADO);
  return {
    nombre: titular.nombre_completo.split(" ")[0],
    solicitudes: filas.map((c) => {
      const datos = datosDe(c.tratamiento);
      return {
        id: c.consentimiento_id,
        tratamiento_id: c.tratamiento_id,
        actividad: c.tratamiento.actividad_tratamiento,
        estado: c.estado as EstadoConsentimiento,
        termino: c.termino_consentimiento,
        version_termino: c.version_termino,
        datos: datos.categorias,
        datos_detalle: datos.detalle,
        fecha_solicitud: c.fecha_solicitud,
        fecha_aceptado: c.fecha_aceptado,
        fecha_rechazo: c.fecha_rechazo,
        fecha_revocacion: c.fecha_revocacion,
        motivo_revocacion: c.motivo_revocacion,
      };
    }),
  };
}

// Solicitud del titular verificado, o error genérico (no distingue "no existe" de "es de otro titular").
async function solicitudDelTitular(db: Db, id: string, entrada: Record<string, unknown>) {
  validarIdentificacion(entrada);
  const titular = await titularVerificado(db, entrada.rut, entrada.correo);
  const c = titular && (await db.consentimiento.findUnique({ where: { consentimiento_id: id } }));
  if (!titular || !c || c.titulares_id !== titular.titulares_id) throw new ErrorDominio("NO_VERIFICADO", MENSAJE_NO_ENCONTRADO);
  return c;
}

// Titular: acepta o rechaza una solicitud pendiente (una sola vez).
// Sin auditoría en la tabla auditoria (exige usuario administrador, como el formulario ARCO): la fila del
// consentimiento guarda el estado, la fecha y el canal de la respuesta.
export async function responderConsentimiento(db: Db, id: string, entrada: Record<string, unknown>, ahora: Date = new Date()) {
  const decision = entrada.decision;
  if (decision !== "ACEPTAR" && decision !== "RECHAZAR") {
    throw new ErrorDominio("VALIDACION", "Datos no válidos", { decision: "Debe ser ACEPTAR o RECHAZAR" });
  }
  const c = await solicitudDelTitular(db, id, entrada);
  if (c.estado !== ESTADO_CONSENTIMIENTO.PENDIENTE) throw new ErrorDominio("CONFLICTO", "Esta solicitud ya fue respondida");
  const acepta = decision === "ACEPTAR";
  // Condicionado al estado leído: dos respuestas simultáneas no pueden aplicarse ambas.
  const r = await db.consentimiento.updateMany({
    where: { consentimiento_id: id, estado: ESTADO_CONSENTIMIENTO.PENDIENTE },
    data: acepta
      ? { estado: ESTADO_CONSENTIMIENTO.OTORGADO, fecha_aceptado: ahora, canal_origen: CANAL_WEB }
      : { estado: ESTADO_CONSENTIMIENTO.RECHAZADO, fecha_rechazo: ahora, canal_origen: CANAL_WEB },
  });
  if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "Esta solicitud ya fue respondida");
  return { id, estado: acepta ? ESTADO_CONSENTIMIENTO.OTORGADO : ESTADO_CONSENTIMIENTO.RECHAZADO };
}

// Titular: retira un consentimiento otorgado. Motivo opcional (máx. 500 caracteres).
export async function revocarConsentimiento(db: Db, id: string, entrada: Record<string, unknown>, ahora: Date = new Date()) {
  const motivo = normalizarTexto(texto(entrada.motivo));
  if (motivo.length > MOTIVO_MAX) throw new ErrorDominio("VALIDACION", "Datos no válidos", { motivo: `Máximo ${MOTIVO_MAX} caracteres` });
  const c = await solicitudDelTitular(db, id, entrada);
  if (c.estado !== ESTADO_CONSENTIMIENTO.OTORGADO) throw new ErrorDominio("CONFLICTO", "Solo se puede retirar un consentimiento otorgado");
  const r = await db.consentimiento.updateMany({
    where: { consentimiento_id: id, estado: ESTADO_CONSENTIMIENTO.OTORGADO },
    data: { estado: ESTADO_CONSENTIMIENTO.REVOCADO, fecha_revocacion: ahora, canal_revocacion: CANAL_WEB, motivo_revocacion: motivo || null },
  });
  if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "Solo se puede retirar un consentimiento otorgado");
  return { id, estado: ESTADO_CONSENTIMIENTO.REVOCADO };
}
