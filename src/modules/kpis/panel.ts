// Regla única de acción vencida (HU-22): la del módulo de riesgos.
import { accionVencida } from "../riesgos/reglas";
export { accionVencida };
// HU-23: panel de KPIs y riesgo consolidado. Funciones puras: filtros de la URL, regla de acción vencida y
// agregaciones. Solo datos organizacionales y conteos (criterio 6): ni responsables ni descripciones.
import { finDiaSantiago, inicioDiaSantiago, isoDia } from "../../lib/fecha";
import { leerTexto } from "../../lib/query";
import { ESTADO, ESTADOS_REGISTRO, type EstadoRegistro } from "../rat/dominios";
import { NIVEL_SIN_EVALUAR, NIVELES_RIESGO, type NivelRiesgo } from "../rat/filtros";
import { parseFecha } from "../rat/validation";
import type { AvisoVencimiento } from "../rat/vencimiento";
import { esNivel, NIVELES, rango, type Nivel } from "../riesgos/matriz";

export type FiltrosKpis = {
  area?: string; // area_prop_id
  estado?: EstadoRegistro;
  riesgo?: NivelRiesgo; // nivel residual vigente
  desde?: Date; // fecha de registro del RAT (created_at), día de Santiago inclusive
  hasta?: Date;
};

// Valores desconocidos o fechas inválidas se ignoran (la URL nunca produce un filtro que no existe).
export function leerFiltrosKpis(sp: URLSearchParams): FiltrosKpis {
  return {
    area: leerTexto(sp, "area", 30).valor,
    estado: ESTADOS_REGISTRO.find((e) => e === sp.get("estado")),
    riesgo: NIVELES_RIESGO.find((n) => n === sp.get("riesgo")),
    desde: parseFecha(sp.get("desde")) ?? undefined,
    hasta: parseFecha(sp.get("hasta")) ?? undefined,
  };
}

export type FilaKpi = {
  tratamiento_id: string;
  actividad_tratamiento: string;
  area_propietaria_id: string;
  estado_registro: string;
  created_at: Date;
  completitud: number;
  inherente: Nivel | null; // nivel_sugerido de la evaluación vigente
  residual: NivelRiesgo; // nivel_asignado de la evaluación vigente (o Sin evaluar)
  controles: number;
  fecha_vencimiento: Date | null;
  aviso_vencimiento: AvisoVencimiento;
};

export type AccionKpi = { accion_mitigacion_id: string; tratamiento_id: string; estado: string; fecha_termino: Date };

// Evaluación vigente de cada RAT: la primera de cada uno en una lista ordenada por fecha_hora desc.
export function evaluacionVigentePorRat<T extends { tratamiento_id: string }>(evaluaciones: readonly T[]): Map<string, T> {
  const m = new Map<string, T>();
  for (const e of evaluaciones) if (!m.has(e.tratamiento_id)) m.set(e.tratamiento_id, e);
  return m;
}

export function filtrarFilasKpi(filas: readonly FilaKpi[], f: FiltrosKpis): FilaKpi[] {
  // Rango en días de Santiago, convertido una vez a instantes (igual que ARCO): desde 00:00 hasta 23:59:59.999 inclusive.
  const desde = f.desde ? inicioDiaSantiago(isoDia(f.desde))?.getTime() : undefined;
  const hasta = f.hasta ? finDiaSantiago(isoDia(f.hasta))?.getTime() : undefined;
  return filas.filter(
    (r) =>
      (!f.area || r.area_propietaria_id === f.area) &&
      (!f.estado || r.estado_registro === f.estado) &&
      (!f.riesgo || r.residual === f.riesgo) &&
      (desde === undefined || r.created_at.getTime() >= desde) &&
      (hasta === undefined || r.created_at.getTime() <= hasta),
  );
}

export type PanelKpis = {
  total: number;
  por_estado: { estado: EstadoRegistro; n: number }[];
  completitud_promedio: number | null;
  vigentes: number;
  por_nivel: { nivel: NivelRiesgo; n: number }[];
  altos_criticos: number;
  residual_promedio: Nivel | null;
  consolidado: FilaKpi[];
  vencimientos: FilaKpi[];
  acciones: { pendientes: number; vencidas: number; lista: (AccionKpi & { vencida: boolean })[] };
};

// Inventario (por estado, completitud) sobre todos los RAT filtrados. Riesgo y vencimientos solo sobre los vigentes
// (Validados, HU-16 criterio 6). Acciones: las no completadas de los RAT filtrados, vencidas primero.
export function calcularPanel(filas: readonly FilaKpi[], acciones: readonly AccionKpi[], hoy: Date): PanelKpis {
  const vigentes = filas.filter((r) => r.estado_registro === ESTADO.VALIDADO);
  const evaluadas = vigentes.map((r) => r.residual).filter(esNivel);
  const ids = new Set(filas.map((r) => r.tratamiento_id));
  const abiertas = acciones
    .filter((a) => ids.has(a.tratamiento_id) && a.estado !== "COMPLETADO")
    .map((a) => ({ ...a, vencida: accionVencida(a, hoy) }))
    .sort((a, b) => Number(b.vencida) - Number(a.vencida) || a.fecha_termino.getTime() - b.fecha_termino.getTime());
  return {
    total: filas.length,
    por_estado: ESTADOS_REGISTRO.map((estado) => ({ estado, n: filas.filter((r) => r.estado_registro === estado).length })),
    completitud_promedio: filas.length ? Math.round(filas.reduce((s, r) => s + r.completitud, 0) / filas.length) : null,
    vigentes: vigentes.length,
    por_nivel: NIVELES_RIESGO.map((nivel) => ({ nivel, n: vigentes.filter((r) => r.residual === nivel).length })),
    altos_criticos: evaluadas.filter((n) => n === "Alto" || n === "Crítico").length,
    residual_promedio: evaluadas.length ? NIVELES[Math.round(evaluadas.reduce((s, n) => s + rango(n), 0) / evaluadas.length)] : null,
    consolidado: [...vigentes].sort(
      (a, b) => rangoResidual(b.residual) - rangoResidual(a.residual) || a.tratamiento_id.localeCompare(b.tratamiento_id),
    ),
    vencimientos: vigentes
      .filter((r) => r.aviso_vencimiento.estado === "POR_VENCER" || r.aviso_vencimiento.estado === "VENCIDO")
      .sort((a, b) => (a.fecha_vencimiento?.getTime() ?? 0) - (b.fecha_vencimiento?.getTime() ?? 0)),
    acciones: { pendientes: abiertas.length, vencidas: abiertas.filter((a) => a.vencida).length, lista: abiertas },
  };
}

// Sin evaluar va al final del consolidado.
function rangoResidual(n: NivelRiesgo): number {
  return n === NIVEL_SIN_EVALUAR ? -1 : rango(n);
}
