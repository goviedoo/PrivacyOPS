// HU-24 a HU-27: registro, evaluación, cierre/reapertura y consulta de incidentes. No se eliminan incidentes.
// Todo cambio de estado queda en historial_incidente (línea de tiempo) y en auditoría.
import { Prisma, type PrismaClient } from "@prisma/client";
import { registrar } from "../../lib/auditoria";
import { rangoPagina } from "../../lib/paginacion";
import { ErrorDominio } from "../rat/errors";
import type { Nivel } from "../riesgos/matriz";
import { estadoTrasEvaluar, transicionar } from "./estados";
import { whereIncidentes, type FiltrosIncidentes } from "./filtros";
import { CAMPOS_INCIDENTE, validarEvaluacion, validarIncidente } from "./reglas";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
type Datos = Record<string, unknown>;

const ENTIDAD = "incidentes";
const MOTIVO_MAX = 5000;

const invalido = (errores: Record<string, string>) => new ErrorDominio("VALIDACION", "Datos no válidos", errores);
const conflicto = () => new ErrorDominio("CONFLICTO", "El incidente cambió mientras se guardaba; recarga la página");

// Colisión de id concurrente (P2002): se reintenta la transacción completa (3 intentos), como en RAT.
async function conReintento<T>(fn: () => Promise<T>): Promise<T> {
  for (let intento = 1; ; intento++) {
    try {
      return await fn();
    } catch (e) {
      if (intento < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

// id = máximo numérico + 1, como RAT-NNN. shortcut: cuando haya carga real, usar una secuencia dedicada.
const formatoId = (prefijo: string, max: bigint | number | null) => `${prefijo}-${String(Number(max ?? 0) + 1).padStart(3, "0")}`;
async function siguienteIdIncidente(tx: Tx) {
  const [{ max }] = await tx.$queryRaw<{ max: bigint | null }[]>`
    SELECT MAX(CAST(SUBSTRING(incidente_sys_id, 5) AS UNSIGNED)) AS max FROM incidente_sys`;
  return formatoId("INC", max);
}
async function siguienteIdEvaluacion(tx: Tx) {
  const [{ max }] = await tx.$queryRaw<{ max: bigint | null }[]>`
    SELECT MAX(CAST(SUBSTRING(eva_incidente_id, 5) AS UNSIGNED)) AS max FROM evaluacion_incidente`;
  return formatoId("EVI", max);
}

async function leerIncidente(db: Db, id: string) {
  const i = await db.incidente_sys.findUnique({ where: { incidente_sys_id: id } });
  if (!i) throw new ErrorDominio("NO_ENCONTRADO", "Incidente no existe");
  return i;
}

// HU-24: nace ABIERTO, con vínculo opcional a uno o más RAT. No se decide aquí la notificación (criterio 7).
export async function crearIncidente(db: Db, datos: Datos, usuarioId: string, ahora: Date = new Date()) {
  const errores = validarIncidente(datos, ahora);
  if (Object.keys(errores).length) throw invalido(errores);
  const rats = [...new Set((datos.rats as string[] | undefined) ?? [])];
  if (rats.length && (await db.tratamiento.count({ where: { tratamiento_id: { in: rats } } })) !== rats.length) {
    throw invalido({ rats: "Algún RAT seleccionado no existe" });
  }
  const campos = Object.fromEntries(Object.keys(CAMPOS_INCIDENTE).map((k) => [k, (datos[k] as string).trim()]));

  return conReintento(() =>
    db.$transaction(async (tx) => {
      const id = await siguienteIdIncidente(tx);
      const inc = await tx.incidente_sys.create({
        data: {
          ...campos,
          incidente_sys_id: id,
          fecha_hora: new Date(datos.fecha_hora as string),
          estado: "ABIERTO",
          usuario_id: usuarioId,
        } as Prisma.incidente_sysUncheckedCreateInput,
      });
      if (rats.length) await tx.incidente_rat.createMany({ data: rats.map((t) => ({ incidente_sys_id: id, tratamiento_id: t })) });
      await tx.historial_incidente.create({ data: { incidente_sys_id: id, usuario_id: usuarioId, estado_nuevo: "ABIERTO" } });
      await registrar(
        { usuarioId, accion: `CREAR_INCIDENTE ${id}`, entidad: ENTIDAD, entidadId: id, valorNuevo: rats.length ? `RAT vinculados: ${rats.join(", ")}` : null },
        tx,
      );
      return inc;
    }),
  );
}

// Transiciones manuales: iniciar evaluación, cerrar (HU-27: resumen + verificación de mitigación) y reabrir (justificación).
export async function cambiarEstadoIncidente(
  db: Db,
  id: string,
  { a, motivo, verificado }: { a: string; motivo?: string | null; verificado?: unknown },
  usuarioId: string,
) {
  const actual = await leerIncidente(db, id);
  const t = transicionar(actual.estado, a, motivo);
  if (t.motivo && t.motivo.length > MOTIVO_MAX) throw invalido({ motivo: `Máximo ${MOTIVO_MAX} caracteres` });
  if (t.a === "CERRADO" && verificado !== true) throw invalido({ verificado: "Confirma que verificaste las acciones de mitigación" });

  return db.$transaction(async (tx) => {
    const r = await tx.incidente_sys.updateMany({
      where: { incidente_sys_id: id, estado: actual.estado },
      data: { estado: t.a, ...(t.a === "CERRADO" && { resumen_seguimiento: t.motivo }) },
    });
    if (r.count !== 1) throw conflicto();
    await tx.historial_incidente.create({
      data: { incidente_sys_id: id, usuario_id: usuarioId, estado_anterior: t.de, estado_nuevo: t.a, motivo: t.motivo },
    });
    await registrar(
      {
        usuarioId,
        accion: `CAMBIAR_ESTADO_INCIDENTE ${id}: ${t.de} -> ${t.a}`,
        entidad: ENTIDAD,
        entidadId: id,
        valorAnterior: t.de,
        valorNuevo: t.motivo ? `${t.a} · ${t.motivo.slice(0, 500)}` : t.a,
      },
      tx,
    );
    return tx.incidente_sys.findUniqueOrThrow({ where: { incidente_sys_id: id } });
  });
}

// HU-25 criterio 1: datos de los RAT vinculados. Nivel de riesgo = nivel_asignado de su evaluación más reciente.
async function ratsVinculados(db: Db, id: string) {
  const vinculos = await db.incidente_rat.findMany({
    where: { incidente_sys_id: id },
    orderBy: { tratamiento_id: "asc" },
    include: {
      tratamiento: {
        select: {
          tratamiento_id: true,
          actividad_tratamiento: true,
          estado_registro: true,
          categorias_datos_detalle: true,
          gran_escala: true,
          usa_ia: true,
          referencia_eipd: true,
          cat_categoria_dato: { select: { nombre: true, tipo: true } },
          tratamiento_categoria_dato: { select: { cat_categoria_dato: { select: { nombre: true } } } },
          registro_evaluacion_riesgo: {
            select: { nivel_asignado: true, eipd_referencia: true },
            orderBy: [{ fecha_hora: "desc" }, { reg_eva_riesgo_id: "desc" }],
            take: 1,
          },
        },
      },
    },
  });
  return vinculos.map(({ tratamiento: t }) => {
    const ultima = t.registro_evaluacion_riesgo[0];
    const categorias = t.tratamiento_categoria_dato.map((c) => c.cat_categoria_dato.nombre).join(", ");
    return {
      tratamiento_id: t.tratamiento_id,
      actividad_tratamiento: t.actividad_tratamiento,
      estado_registro: t.estado_registro,
      categorias: categorias || t.categorias_datos_detalle || "",
      categoria_max: t.cat_categoria_dato.nombre,
      sensible: t.cat_categoria_dato.tipo === "Sensible",
      gran_escala: t.gran_escala,
      usa_ia: t.usa_ia,
      referencia_eipd: t.referencia_eipd ?? ultima?.eipd_referencia ?? null,
      nivel_riesgo: ultima?.nivel_asignado ?? null,
    };
  });
}
export type RatVinculado = Awaited<ReturnType<typeof ratsVinculados>>[number];

// HU-25: guarda una evaluación (histórico) y deja el incidente En mitigación con severidad = nivel asignado.
export async function evaluarIncidente(db: Db, id: string, datos: Datos, usuarioId: string) {
  const actual = await leerIncidente(db, id);
  const destino = estadoTrasEvaluar(actual.estado);
  const { errores, propuesto } = validarEvaluacion(datos, await ratsVinculados(db, id));
  if (Object.keys(errores).length) throw invalido(errores);
  const asignado = datos.nivel_asignado as Nivel;
  const notificar = datos.notificar_apdp as boolean;

  return conReintento(() =>
    db.$transaction(async (tx) => {
      const r = await tx.incidente_sys.updateMany({
        where: { incidente_sys_id: id, estado: actual.estado },
        data: { estado: destino, severidad: asignado },
      });
      if (r.count !== 1) throw conflicto();
      const evaId = await siguienteIdEvaluacion(tx);
      const eva = await tx.evaluacion_incidente.create({
        data: {
          eva_incidente_id: evaId,
          incidente_sys_id: id,
          usuario_id: usuarioId,
          tipologia_datos: (datos.tipologia_datos as string).trim(),
          titulares_afectados: datos.titulares_afectados as number,
          sistemas_afectados_n: datos.sistemas_afectados_n as number,
          probabilidad: datos.probabilidad as Nivel,
          impacto: datos.impacto as Nivel,
          nivel_propuesto: propuesto as Nivel,
          nivel_asignado: asignado,
          justificacion_ajuste: asignado !== propuesto ? (datos.justificacion_ajuste as string).trim() : null,
          notificar_apdp: notificar,
          fundamento_notificacion: (datos.fundamento_notificacion as string).trim(),
        },
      });
      if (actual.estado !== destino) {
        await tx.historial_incidente.create({
          data: { incidente_sys_id: id, usuario_id: usuarioId, estado_anterior: actual.estado, estado_nuevo: destino, motivo: `Evaluación ${evaId}` },
        });
      }
      await registrar(
        {
          usuarioId,
          accion: `EVALUAR_INCIDENTE ${id}: ${evaId} nivel ${asignado} (propuesto ${propuesto}) · notificar APDP: ${notificar ? "Sí" : "No"}`,
          entidad: ENTIDAD,
          entidadId: id,
          valorAnterior: actual.estado,
          valorNuevo: destino,
        },
        tx,
      );
      return eva;
    }),
  );
}

// HU-26: listado paginado con filtros en SQL. Si la página pedida está fuera de rango, se muestra la última.
export async function listarIncidentes(db: Db, filtros: FiltrosIncidentes, { page, pageSize }: { page: number; pageSize: number }) {
  const where = whereIncidentes(filtros);
  const total = await db.incidente_sys.count({ where });
  const pagina = Math.min(page, rangoPagina({ total, page, pageSize }).paginas);
  const items = await db.incidente_sys.findMany({
    where,
    orderBy: [{ fecha_hora: "desc" }, { incidente_sys_id: "desc" }],
    skip: (pagina - 1) * pageSize,
    take: pageSize,
    select: {
      incidente_sys_id: true,
      tipo: true,
      fecha_hora: true,
      sistemas_afectados: true,
      severidad: true,
      estado: true,
      incidente_rat: { select: { tratamiento_id: true }, orderBy: { tratamiento_id: "asc" } },
    },
  });
  return {
    items: items.map(({ incidente_rat, ...i }) => ({ ...i, rats: incidente_rat.map((r) => r.tratamiento_id) })),
    total,
    page: pagina,
    pageSize,
    ...rangoPagina({ total, page: pagina, pageSize }),
  };
}

// Opciones de los selectores: tipos ya registrados (filtro) y RAT disponibles (filtro y vínculo).
export async function opcionesIncidentes(db: Db) {
  const [tipos, rats] = await Promise.all([
    db.incidente_sys.findMany({ distinct: ["tipo"], select: { tipo: true }, orderBy: { tipo: "asc" } }),
    db.tratamiento.findMany({ select: { tratamiento_id: true, actividad_tratamiento: true }, orderBy: { tratamiento_id: "asc" } }),
  ]);
  return { tipos: tipos.map((t) => t.tipo), rats };
}

// HU-26 criterio 4: datos, RAT vinculados, evaluaciones (la primera es la vigente) y línea de tiempo. Null si no existe.
export async function obtenerIncidente(db: Db, id: string) {
  const inc = await db.incidente_sys.findUnique({
    where: { incidente_sys_id: id },
    include: {
      evaluacion_incidente: { orderBy: [{ fecha_hora: "desc" }, { eva_incidente_id: "desc" }] },
      historial_incidente: {
        orderBy: [{ fecha_hora: "asc" }, { historial_incidente_id: "asc" }],
        include: { usuario_administrador: { select: { nombre: true, correo_electronico: true } } },
      },
    },
  });
  if (!inc) return null;
  const { evaluacion_incidente, historial_incidente, ...datos } = inc;
  return {
    ...datos,
    rats: await ratsVinculados(db, id),
    evaluaciones: evaluacion_incidente,
    historial: historial_incidente.map(({ usuario_administrador: u, ...h }) => ({ ...h, usuario: u.nombre || u.correo_electronico })),
  };
}

// Cuántos incidentes hay en cada estado con los demás filtros aplicados (resumen sobre el historial).
export async function conteoPorEstado(db: Db, filtros: FiltrosIncidentes): Promise<Record<string, number>> {
  const { estado: _estado, ...resto } = filtros;
  const filas = await db.incidente_sys.groupBy({ by: ["estado"], where: whereIncidentes(resto), _count: { _all: true } });
  return Object.fromEntries(filas.map((f) => [f.estado, f._count._all]));
}
