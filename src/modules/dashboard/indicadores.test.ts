import { describe, expect, it } from "vitest";
import { accionVencida } from "../riesgos/reglas";
import { condicionAccionVencida, construirAlertas, dashboardParaRol, MAX_ALERTAS, ratDesdeGrupos, type Dashboard, type SolicitudParaIndicadores } from "./indicadores";

// HU-33: indicadores. Las cuentas (COUNT) se calculan en SQL; aquí se prueban las funciones puras.
const AHORA = new Date("2026-11-23T12:00:00.000Z");
const DIA = 24 * 60 * 60 * 1000;
const en = (dias: number) => new Date(AHORA.getTime() + dias * DIA);

let n = 0;
const sol = (estado: string, limite: Date | null, tipo = "Acceso"): SolicitudParaIndicadores => {
  n += 1;
  return { solicitud_arco_id: `SOL-${n}`, numero_caso: `ARCO-${n}`, soli_tipo: tipo, estado_arco_id: estado, fecha_hora_limite: limite };
};

describe("condicionAccionVencida (HU-22 criterio 3, en SQL)", () => {
  it("fija el día de Chile: 26 nov 22:30 en Santiago no cuenta como vencida la acción del 26", () => {
    expect(condicionAccionVencida(new Date("2026-11-27T01:30:00Z"))).toEqual({
      estado: { not: "COMPLETADO" },
      fecha_termino: { lt: new Date("2026-11-26T00:00:00Z") },
    });
  });
});

describe("construirAlertas (HU-33)", () => {
  it("alta antes que media y, dentro de cada criticidad, la fecha límite más cercana primero", () => {
    const alertas = construirAlertas(
      [sol("RECIBIDA", en(-2), "Rectificación"), sol("RECIBIDA", en(-7), "Oposición")],
      [sol("RECIBIDA", en(1), "Bloqueo"), sol("RECIBIDA", en(3), "Supresión")],
    );
    expect(alertas.map((a) => [a.tipo, a.criticidad, a.titulo])).toEqual([
      ["ARCO_VENCIDA", "alta", "Solicitud ARCO de Oposición vencida"],
      ["ARCO_VENCIDA", "alta", "Solicitud ARCO de Rectificación vencida"],
      ["ARCO_POR_VENCER", "media", "Solicitud ARCO de Bloqueo por vencer"],
      ["ARCO_POR_VENCER", "media", "Solicitud ARCO de Supresión por vencer"],
    ]);
  });

  it("limita las alertas a MAX_ALERTAS", () => {
    const muchas = Array.from({ length: 14 }, (_, i) => sol("RECIBIDA", en(-(i + 1))));
    expect(construirAlertas(muchas, [])).toHaveLength(MAX_ALERTAS);
  });

  it("referencia: número de caso (o id si no hay), sin datos personales del titular", () => {
    const conCaso = { ...sol("RECIBIDA", en(-1)), numero_caso: "ARCO-REF-1" };
    const sinCaso = { ...sol("RECIBIDA", en(-2)), numero_caso: null, solicitud_arco_id: "ARCO-ID-2" };
    const alertas = construirAlertas([conCaso, sinCaso], []);
    // Orden por fecha límite: la de -2 días (sin número de caso) va antes que la de -1 día.
    expect(alertas.map((a) => a.referencia)).toEqual(["ARCO-ID-2", "ARCO-REF-1"]);
    expect(Object.keys(alertas[0]).sort()).toEqual(["criticidad", "referencia", "tipo", "titulo"]);
  });

  it("acciones vencidas: alta, ordenadas por fecha de término junto a las ARCO vencidas", () => {
    const alertas = construirAlertas([sol("RECIBIDA", en(-2))], [], [
      { accion_mitigacion_id: "MIT-1", tratamiento_id: "RAT-1", fecha_termino: en(-5) },
    ]);
    expect(alertas.map((a) => [a.tipo, a.criticidad, a.referencia])).toEqual([
      ["ACCION_VENCIDA", "alta", "MIT-1 · RAT-1"],
      ["ARCO_VENCIDA", "alta", alertas[1].referencia],
    ]);
  });

  it("sin filas: sin alertas", () => {
    expect(construirAlertas([], [])).toEqual([]);
  });
});

describe("ratDesdeGrupos (HU-33)", () => {
  it("total y conteo por estado (Borrador, En revisión, Validado)", () => {
    expect(
      ratDesdeGrupos([
        { estado_registro: "Borrador", n: 2 },
        { estado_registro: "En revisión (sin validar)", n: 3 },
        { estado_registro: "Validado", n: 4 },
        { estado_registro: "Dado de baja", n: 1 },
      ]),
    ).toEqual({ total: 10, borradores: 2, en_revision: 3, aprobados: 4, por_vencer: 0, por_vencer_urgentes: 0, vencidos: 0 });
  });

  it("sin grupos: todo a cero", () => {
    expect(ratDesdeGrupos([])).toEqual({ total: 0, borradores: 0, en_revision: 0, aprobados: 0, por_vencer: 0, por_vencer_urgentes: 0, vencidos: 0 });
  });

  it("incluye los vencimientos derivados que recibe (HU-20)", () => {
    expect(ratDesdeGrupos([{ estado_registro: "Validado", n: 2 }], { por_vencer: 1, por_vencer_urgentes: 1, vencidos: 1 })).toEqual({
      total: 2, borradores: 0, en_revision: 0, aprobados: 2, por_vencer: 1, por_vencer_urgentes: 1, vencidos: 1,
    });
  });
});

describe("dashboardParaRol (HU-33, A)", () => {
  const d: Dashboard = {
    arco: { pendientes: 3, vencidas: 1, por_vencer: 2 },
    rat: { total: 10, borradores: 2, en_revision: 3, aprobados: 4, por_vencer: 1, por_vencer_urgentes: 1, vencidos: 1 },
    incidentes: { abiertos: 3, criticos: 1 },
    riesgos: { criticos_vigentes: 2, acciones_vencidas: 1 },
    alertas: [
      { tipo: "ARCO_VENCIDA", titulo: "t", referencia: "r", criticidad: "alta" },
      { tipo: "ACCION_VENCIDA", titulo: "a", referencia: "MIT-1 · RAT-1", criticidad: "alta" },
    ],
  };
  const ceros = { total: 0, borradores: 0, en_revision: 0, aprobados: 0, por_vencer: 0, por_vencer_urgentes: 0, vencidos: 0 };

  it("SUPERADMIN y AUDITOR ven el bloque RAT", () => {
    expect(dashboardParaRol(d, "SUPERADMIN", true).rat).toEqual(d.rat);
    expect(dashboardParaRol(d, "AUDITOR", true).rat).toEqual(d.rat);
  });

  it("DPO ve exactamente lo mismo que SUPERADMIN (RAT, incidentes, riesgos y alertas)", () => {
    expect(dashboardParaRol(d, "DPO", true)).toEqual(dashboardParaRol(d, "SUPERADMIN", true));
    expect(dashboardParaRol(d, "DPO", true).rat).toEqual(d.rat);
    expect(dashboardParaRol(d, "DPO", true).riesgos).toEqual(d.riesgos);
    expect(dashboardParaRol(d, "DPO", true).alertas).toEqual(d.alertas);
  });

  it("OPERATIVO no ve RAT, incidentes ni riesgos: van a cero, sin alertas de acciones; ARCO no cambia", () => {
    const r = dashboardParaRol(d, "OPERATIVO", false);
    expect(r.rat).toEqual(ceros);
    expect(r.incidentes).toEqual({ abiertos: 0, criticos: 0 });
    expect(r.riesgos).toEqual({ criticos_vigentes: 0, acciones_vencidas: 0 });
    expect(r.arco).toEqual(d.arco);
    expect(r.alertas.map((a) => a.tipo)).toEqual(["ARCO_VENCIDA"]);
  });

  it("AUDITOR ve incidentes, riesgos y alertas de acciones", () => {
    const r = dashboardParaRol(d, "AUDITOR", true);
    expect(r.incidentes).toEqual(d.incidentes);
    expect(r.riesgos).toEqual(d.riesgos);
    expect(r.alertas).toEqual(d.alertas);
  });

  it("sin permiso de RAT (puedeVerRat false) va a cero aunque el rol sea de consulta", () => {
    expect(dashboardParaRol(d, "AUDITOR", false).rat).toEqual(ceros);
  });

  it("un rol desconocido no ve RAT aunque se pase puedeVerRat", () => {
    expect(dashboardParaRol(d, "INVENTADO", true).rat).toEqual(ceros);
  });

  it("no modifica el dashboard original", () => {
    dashboardParaRol(d, "OPERATIVO", false);
    expect(d.rat.total).toBe(10);
  });
});

describe("condicionAccionVencida (HU-22: mismo día de Santiago que accionVencida)", () => {
  const termino = (d: string) => new Date(`${d}T00:00:00Z`);
  const limite = (ahora: Date) => (condicionAccionVencida(ahora).fecha_termino as { lt: Date }).lt;

  it("a las 22:00 de Santiago (ya mañana en UTC) compara contra el día de Santiago, no el UTC", () => {
    const ahora = new Date("2026-11-26T01:00:00Z"); // 22:00 del 25 en Santiago
    expect(limite(ahora)).toEqual(termino("2026-11-25"));
  });

  it("coincide con accionVencida en el borde del día (verano e invierno)", () => {
    for (const [ahora, dia] of [
      ["2026-11-26T01:00:00Z", "2026-11-25"],
      ["2026-11-26T03:00:00Z", "2026-11-25"],
      ["2026-07-15T03:30:00Z", "2026-07-14"],
      ["2026-07-15T04:00:00Z", "2026-07-14"],
    ] as const) {
      const a = new Date(ahora);
      const enSql = termino(dia).getTime() < limite(a).getTime();
      expect(enSql).toBe(accionVencida({ fecha_termino: termino(dia), estado: "PENDIENTE" }, a));
    }
  });
});
