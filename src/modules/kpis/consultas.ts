import type { PrismaClient } from "@prisma/client";
import { umbralesRat } from "../../lib/alertas-config";
import { nivelRiesgoDe } from "../rat/bandeja";
import { avisadorVencimiento, vencimientoRat } from "../rat/vencimiento";
import { completitud } from "../rat/vigencia";
import { esNivel } from "../riesgos/matriz";
import { calcularPanel, evaluacionVigentePorRat, filtrarFilasKpi, type FilaKpi, type FiltrosKpis } from "./panel";

// HU-23: lee RAT, evaluaciones (con nº de controles) y acciones no completadas, y agrega en memoria.
// shortcut: carga las tablas completas (volumen del MVP), como la bandeja RAT; con volumen, agregar en SQL.
export async function obtenerPanelKpis(db: PrismaClient, filtros: FiltrosKpis, { hoy = new Date(), umbrales = umbralesRat() } = {}) {
  const [rats, evaluaciones, acciones] = await Promise.all([
    db.tratamiento.findMany({ orderBy: { tratamiento_id: "asc" } }),
    db.registro_evaluacion_riesgo.findMany({
      select: { tratamiento_id: true, nivel_sugerido: true, nivel_asignado: true, _count: { select: { control_riesgo: true } } },
      orderBy: [{ fecha_hora: "desc" }, { reg_eva_riesgo_id: "desc" }],
    }),
    db.accion_mitigacion.findMany({
      where: { estado: { not: "COMPLETADO" } },
      select: { accion_mitigacion_id: true, tratamiento_id: true, estado: true, fecha_termino: true },
    }),
  ]);
  const vigente = evaluacionVigentePorRat(evaluaciones);
  const avisar = avisadorVencimiento(hoy, umbrales);
  const filas: FilaKpi[] = rats.map((r) => {
    const e = vigente.get(r.tratamiento_id);
    const fechaVencimiento = vencimientoRat({ fechaUltimaRevision: r.fecha_ultima_revision });
    const aviso = avisar(fechaVencimiento);
    return {
      tratamiento_id: r.tratamiento_id,
      actividad_tratamiento: r.actividad_tratamiento,
      area_propietaria_id: r.area_propietaria_id,
      estado_registro: r.estado_registro,
      created_at: r.created_at,
      completitud: completitud(r),
      inherente: e && esNivel(e.nivel_sugerido) ? e.nivel_sugerido : null,
      residual: nivelRiesgoDe(e?.nivel_asignado),
      controles: e?._count.control_riesgo ?? 0,
      fecha_vencimiento: fechaVencimiento,
      aviso_vencimiento: aviso,
    };
  });
  return calcularPanel(filtrarFilasKpi(filas, filtros), acciones, hoy);
}
