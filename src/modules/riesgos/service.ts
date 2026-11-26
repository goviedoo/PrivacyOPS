// HU-21 y HU-22: evaluación de riesgo de un RAT (histórico: la vigente es la más reciente) y plan de mitigación.
// Reglas en reglas.ts y matriz.ts; aquí persistencia y auditoría (con valor anterior/nuevo).
import type { PrismaClient } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { registrar } from "../../lib/auditoria";
import { parseFecha } from "../rat/validation";
import { ErrorDominio } from "../rat/errors";
import { nivelDeMatriz } from "./matriz";
import { ESTADOS_ACCION, nivelResidual, validarAccion, validarEvaluacion, validarResponsable } from "./reglas";

type Db = PrismaClient;
const ENTIDAD = "riesgos";

const VIGENTE_PRIMERO = [{ fecha_hora: "desc" }, { reg_eva_riesgo_id: "desc" }] as const;

async function exigirRat(db: Db, ratId: string) {
  if (!(await db.tratamiento.findUnique({ where: { tratamiento_id: ratId }, select: { tratamiento_id: true } }))) {
    throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  }
}

// Resumen auditable de una evaluación (sin datos personales).
const resumen = (e: { probabilidad: string | null; impacto: string | null; nivel_sugerido: string | null; nivel_asignado: string; controles: number }) =>
  JSON.stringify({ probabilidad: e.probabilidad, impacto: e.impacto, inherente: e.nivel_sugerido, residual: e.nivel_asignado, controles: e.controles });

// Histórico de evaluaciones de un RAT, la vigente primero.
export async function listarEvaluaciones(db: Db, ratId: string) {
  await exigirRat(db, ratId);
  return db.registro_evaluacion_riesgo.findMany({
    where: { tratamiento_id: ratId },
    include: {
      control_riesgo: { orderBy: { control_riesgo_id: "asc" } },
      usuario_administrador: { select: { nombre: true, correo_electronico: true } },
    },
    orderBy: [...VIGENTE_PRIMERO],
  });
}

// Cada evaluación es un registro nuevo. La primera se audita como creación; las siguientes como modificación,
// con la vigente anterior como valor anterior (HU-21 criterio 7).
export async function registrarEvaluacion(db: Db, ratId: string, entrada: Record<string, unknown>, usuarioId: string) {
  const { errores, datos } = validarEvaluacion(entrada);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
  await exigirRat(db, ratId);
  const inherente = nivelDeMatriz(datos.probabilidad, datos.impacto);
  const residual = nivelResidual(inherente, datos.controles.map((c) => c.tipo));

  return db.$transaction(async (tx) => {
    const anterior = await tx.registro_evaluacion_riesgo.findFirst({
      where: { tratamiento_id: ratId },
      include: { _count: { select: { control_riesgo: true } } },
      orderBy: [...VIGENTE_PRIMERO],
    });
    const evaluacion = await tx.registro_evaluacion_riesgo.create({
      data: {
        reg_eva_riesgo_id: `EVR-${randomUUID().slice(0, 8)}`,
        tratamiento_id: ratId,
        usuario_id: usuarioId,
        probabilidad: datos.probabilidad,
        impacto: datos.impacto,
        nivel_sugerido: inherente,
        nivel_asignado: residual,
        eipd_referencia: datos.eipd_referencia,
        control_riesgo: { create: datos.controles },
      },
      include: { control_riesgo: { orderBy: { control_riesgo_id: "asc" } } },
    });
    await registrar(
      {
        usuarioId,
        accion: `${anterior ? "MODIFICAR" : "CREAR"}_EVALUACION_RIESGO ${ratId}`,
        entidad: ENTIDAD,
        entidadId: evaluacion.reg_eva_riesgo_id,
        valorAnterior: anterior ? resumen({ ...anterior, controles: anterior._count.control_riesgo }) : null,
        valorNuevo: resumen({ ...evaluacion, controles: evaluacion.control_riesgo.length }),
      },
      tx,
    );
    return evaluacion;
  });
}

// Plan de mitigación de un RAT (todas sus evaluaciones), por fecha de término.
export async function listarAcciones(db: Db, ratId: string) {
  await exigirRat(db, ratId);
  return db.accion_mitigacion.findMany({
    where: { tratamiento_id: ratId },
    orderBy: [{ fecha_termino: "asc" }, { accion_mitigacion_id: "asc" }],
  });
}

// Alta de una acción asociada a la evaluación vigente del RAT y al RAT (HU-22 criterio 1). Nace PENDIENTE.
export async function crearAccion(db: Db, ratId: unknown, entrada: Record<string, unknown>, usuarioId: string) {
  const { errores, datos } = validarAccion(entrada);
  if (typeof ratId !== "string" || !ratId) errores.tratamiento_id = "Obligatorio";
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
  const id = ratId as string;
  await exigirRat(db, id);
  const vigente = await db.registro_evaluacion_riesgo.findFirst({ where: { tratamiento_id: id }, orderBy: [...VIGENTE_PRIMERO] });
  if (!vigente) throw new ErrorDominio("VALIDACION", "Registra primero la evaluación de riesgo del RAT", { tratamiento_id: "Sin evaluación de riesgo" });

  return db.$transaction(async (tx) => {
    const accion = await tx.accion_mitigacion.create({
      data: {
        accion_mitigacion_id: `MIT-${randomUUID().slice(0, 8)}`,
        reg_eva_riesgo_id: vigente.reg_eva_riesgo_id,
        tratamiento_id: id,
        descripcion: datos.descripcion,
        responsable: datos.responsable,
        fecha_inicio: parseFecha(datos.fecha_inicio)!,
        fecha_termino: parseFecha(datos.fecha_termino)!,
      },
    });
    await registrar(
      {
        usuarioId,
        accion: `CREAR_ACCION_MITIGACION ${id}`,
        entidad: ENTIDAD,
        entidadId: accion.accion_mitigacion_id,
        valorNuevo: JSON.stringify({ responsable: accion.responsable, estado: accion.estado, fecha_termino: datos.fecha_termino }),
      },
      tx,
    );
    return accion;
  });
}

// Cambio de estado y/o responsable. Cada cambio queda en auditoría con anterior/nuevo (HU-22 criterio 4).
// Nada aquí depende del vencimiento: la acción solo se cierra a mano (criterio 6).
export async function actualizarAccion(db: Db, accionId: string, entrada: Record<string, unknown>, usuarioId: string) {
  const errores: Record<string, string> = {};
  const cambios: { estado?: string; responsable?: string } = {};
  if (entrada.estado !== undefined) {
    if (!(ESTADOS_ACCION as readonly unknown[]).includes(entrada.estado)) errores.estado = "Valor no válido";
    else cambios.estado = entrada.estado as string;
  }
  if (entrada.responsable !== undefined) {
    const r = typeof entrada.responsable === "string" ? entrada.responsable.trim() : "";
    Object.assign(errores, validarResponsable(r));
    cambios.responsable = r;
  }
  if (!errores.estado && !errores.responsable && Object.keys(cambios).length === 0) errores.estado = "Indica estado o responsable";
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);

  return db.$transaction(async (tx) => {
    const actual = await tx.accion_mitigacion.findUnique({ where: { accion_mitigacion_id: accionId } });
    if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "Acción no existe");
    // Condición sobre los valores leídos: si otro los cambió entre medio, no se pisa.
    const r = await tx.accion_mitigacion.updateMany({
      where: { accion_mitigacion_id: accionId, estado: actual.estado, responsable: actual.responsable },
      data: cambios,
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "La acción cambió mientras se guardaba");
    for (const campo of ["estado", "responsable"] as const) {
      const nuevo = cambios[campo];
      if (nuevo === undefined || nuevo === actual[campo]) continue;
      await registrar(
        {
          usuarioId,
          accion: `${campo === "estado" ? "CAMBIAR_ESTADO" : "CAMBIAR_RESPONSABLE"}_ACCION_MITIGACION ${actual.tratamiento_id}`,
          entidad: ENTIDAD,
          entidadId: accionId,
          valorAnterior: actual[campo],
          valorNuevo: nuevo,
        },
        tx,
      );
    }
    return tx.accion_mitigacion.findUniqueOrThrow({ where: { accion_mitigacion_id: accionId } });
  });
}
