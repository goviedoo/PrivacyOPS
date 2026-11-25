import type { Prisma, PrismaClient } from "@prisma/client";
import { umbralesArco, umbralesRat } from "../../lib/alertas-config";
import { ESTADO } from "../rat/dominios";
import { contarVencimientos, vencimientoRat } from "../rat/vencimiento";
import { ESTADOS_PENDIENTES, ESTADOS_SIN_PLAZO } from "../arco/estados";
import { finVentanaPorVencer } from "../arco/plazo";
import { puede } from "../usuarios/matriz";

// HU-33: indicadores agregados. No incluyen datos personales del titular (solo número de caso y tipo).
export type Dashboard = {
  arco: { pendientes: number; vencidas: number; por_vencer: number };
  // por_vencer y vencidos: vencimientos derivados (HU-20) de los RAT Validados, que son los vigentes para KPIs (HU-16 criterio 6).
  rat: { total: number; borradores: number; en_revision: number; aprobados: number; por_vencer: number; vencidos: number };
  alertas: { tipo: "ARCO_VENCIDA" | "ARCO_POR_VENCER"; titulo: string; referencia: string; criticidad: "alta" | "media" }[];
};

export const MAX_ALERTAS = 10;

export type SolicitudParaIndicadores = {
  solicitud_arco_id: string;
  numero_caso: string | null;
  soli_tipo: string;
  estado_arco_id: string;
  fecha_hora_limite: Date | null;
};

// Criterios de plazo en SQL, equivalentes a plazoVencidoSolicitud (src/modules/arco/plazo.ts):
// - vencida: ni RESPONDIDA ni CERRADA (ya no corren plazo) y fecha límite anterior a ahora (sin fecha límite no cuenta).
// - por vencer: ni RESPONDIDA ni CERRADA, no vencida (límite >= ahora) y límite dentro de la ventana de aviso (umbralesArco,
//   ALERTA_ARCO_UMBRALES; la ventana es el día de Santiago de max(umbrales)). Igual que plazoPorVencer en plazo.ts.
// Así los conteos y las alertas no cargan todas las solicitudes en memoria.
export function condicionVencidas(ahora: Date): Prisma.solicitud_arcoWhereInput {
  return { estado_arco_id: { notIn: [...ESTADOS_SIN_PLAZO] }, fecha_hora_limite: { lt: ahora } };
}

export function condicionPorVencer(ahora: Date, umbrales: readonly number[] = umbralesArco()): Prisma.solicitud_arcoWhereInput {
  return { estado_arco_id: { notIn: [...ESTADOS_SIN_PLAZO] }, fecha_hora_limite: { gte: ahora, lte: finVentanaPorVencer(ahora, umbrales) } };
}

// Alertas: alta antes que media; dentro de cada criticidad, la fecha límite más cercana primero. Máximo MAX_ALERTAS.
// Recibe ya acotadas (las MAX_ALERTAS más próximas de cada grupo): el top de la unión sale de ahí.
export function construirAlertas(
  vencidas: SolicitudParaIndicadores[],
  porVencer: SolicitudParaIndicadores[],
): Dashboard["alertas"] {
  const alerta = (
    s: SolicitudParaIndicadores,
    tipo: Dashboard["alertas"][number]["tipo"],
    criticidad: Dashboard["alertas"][number]["criticidad"],
  ) => ({
    tipo,
    titulo: tipo === "ARCO_VENCIDA" ? `Solicitud ARCO de ${s.soli_tipo} vencida` : `Solicitud ARCO de ${s.soli_tipo} por vencer`,
    referencia: s.numero_caso ?? s.solicitud_arco_id,
    criticidad,
    limite: s.fecha_hora_limite?.getTime() ?? 0,
  });

  return [
    ...vencidas.map((s) => alerta(s, "ARCO_VENCIDA", "alta")),
    ...porVencer.map((s) => alerta(s, "ARCO_POR_VENCER", "media")),
  ]
    .sort((a, b) => (a.criticidad === b.criticidad ? a.limite - b.limite : a.criticidad === "alta" ? -1 : 1))
    .slice(0, MAX_ALERTAS)
    .map(({ limite: _limite, ...resto }) => resto);
}

// Conteo de RAT por estado (groupBy) a bloque del dashboard.
export function ratDesdeGrupos(
  ratPorEstado: { estado_registro: string; n: number }[],
  vencimientos: { por_vencer: number; vencidos: number } = { por_vencer: 0, vencidos: 0 },
): Dashboard["rat"] {
  const contar = (estado: string) => ratPorEstado.filter((r) => r.estado_registro === estado).reduce((acc, r) => acc + r.n, 0);
  return {
    total: ratPorEstado.reduce((acc, r) => acc + r.n, 0),
    borradores: contar(ESTADO.BORRADOR),
    en_revision: contar(ESTADO.EN_REVISION),
    aprobados: contar(ESTADO.VALIDADO),
    por_vencer: vencimientos.por_vencer,
    vencidos: vencimientos.vencidos,
  };
}

// HU-20: vencimientos de los RAT Validados (vigentes, HU-16 criterio 6). Se derivan de la fecha de última revisión.
export async function contarVencimientosRat(db: PrismaClient, ahora: Date, umbrales: readonly number[] = umbralesRat()) {
  const validados = await db.tratamiento.findMany({ where: { estado_registro: ESTADO.VALIDADO }, select: { fecha_ultima_revision: true } });
  return contarVencimientos(
    validados.map((r) => vencimientoRat({ fechaUltimaRevision: r.fecha_ultima_revision })),
    ahora,
    umbrales,
  );
}

// A: el bloque RAT solo se muestra si el rol puede consultar RAT (matriz); si no, va a cero.
// Función pura (sin dependencias de servidor) para que la UI y la ruta usen la misma regla.
export function dashboardParaRol(d: Dashboard, rol: string, puedeVerRat: boolean): Dashboard {
  if (puedeVerRat && puede(rol, "rat", "consultar")) return d;
  return { ...d, rat: { total: 0, borradores: 0, en_revision: 0, aprobados: 0, por_vencer: 0, vencidos: 0 } };
}

const SELECCION_ALERTA = {
  solicitud_arco_id: true,
  numero_caso: true,
  soli_tipo: true,
  estado_arco_id: true,
  fecha_hora_limite: true,
} satisfies Prisma.solicitud_arcoSelect;

// E: solo se traen filas para las alertas (MAX_ALERTAS por grupo, las de límite más cercano); el resto son COUNT.
export async function obtenerDashboard(db: PrismaClient, ahora: Date, umbrales: readonly number[] = umbralesArco()): Promise<Dashboard> {
  const [pendientes, vencidas, porVencer, filasVencidas, filasPorVencer, ratPorEstado] = await Promise.all([
    db.solicitud_arco.count({ where: { estado_arco_id: { in: [...ESTADOS_PENDIENTES] } } }),
    db.solicitud_arco.count({ where: condicionVencidas(ahora) }),
    db.solicitud_arco.count({ where: condicionPorVencer(ahora, umbrales) }),
    db.solicitud_arco.findMany({
      where: condicionVencidas(ahora),
      select: SELECCION_ALERTA,
      orderBy: { fecha_hora_limite: "asc" },
      take: MAX_ALERTAS,
    }),
    db.solicitud_arco.findMany({
      where: condicionPorVencer(ahora, umbrales),
      select: SELECCION_ALERTA,
      orderBy: { fecha_hora_limite: "asc" },
      take: MAX_ALERTAS,
    }),
    db.tratamiento.groupBy({ by: ["estado_registro"], _count: { _all: true } }),
  ]);
  return {
    arco: { pendientes, vencidas, por_vencer: porVencer },
    rat: ratDesdeGrupos(
      ratPorEstado.map((g) => ({ estado_registro: g.estado_registro, n: g._count._all })),
      await contarVencimientosRat(db, ahora),
    ),
    alertas: construirAlertas(filasVencidas, filasPorVencer),
  };
}
