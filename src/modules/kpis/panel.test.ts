import { describe, expect, it } from "vitest";
import { accionVencida, calcularPanel, evaluacionVigentePorRat, filtrarFilasKpi, leerFiltrosKpis, type AccionKpi, type FilaKpi } from "./panel";
import type { AvisoVencimiento, EstadoVencimiento } from "../rat/vencimiento";

const aviso = (estado: EstadoVencimiento): AvisoVencimiento => ({ estado, dias: null, umbral: null, urgente: false });

// HU-23: agregaciones puras del panel de KPIs.
const HOY = new Date("2026-11-25T15:00:00.000Z");
const dia = (iso: string) => new Date(`${iso}T00:00:00Z`);

const fila = (id: string, extra: Partial<FilaKpi> = {}): FilaKpi => ({
  tratamiento_id: id,
  actividad_tratamiento: `Actividad ${id}`,
  area_propietaria_id: "AREA-1",
  estado_registro: "Validado",
  created_at: dia("2026-06-01"),
  completitud: 100,
  inherente: null,
  residual: "Sin evaluar",
  controles: 0,
  fecha_vencimiento: null,
  aviso_vencimiento: { estado: "VIGENTE", dias: null, umbral: null, urgente: false },
  ...extra,
});
const accion = (id: string, rat: string, estado: string, termino: string): AccionKpi => ({
  accion_mitigacion_id: id,
  tratamiento_id: rat,
  estado,
  fecha_termino: dia(termino),
});

describe("accionVencida (HU-22 criterio 3)", () => {
  it("vencida si el término es anterior a hoy y no está completada; hoy aún no vence", () => {
    expect(accionVencida({ estado: "PENDIENTE", fecha_termino: dia("2026-11-24") }, HOY)).toBe(true);
    expect(accionVencida({ estado: "EN_CURSO", fecha_termino: dia("2026-11-24") }, HOY)).toBe(true);
    expect(accionVencida({ estado: "PENDIENTE", fecha_termino: dia("2026-11-25") }, HOY)).toBe(false);
    expect(accionVencida({ estado: "COMPLETADO", fecha_termino: dia("2026-01-01") }, HOY)).toBe(false);
  });
});

describe("evaluacionVigentePorRat", () => {
  it("toma la primera de cada RAT (lista ordenada por fecha desc)", () => {
    const m = evaluacionVigentePorRat([
      { tratamiento_id: "R1", nivel: "Alto" },
      { tratamiento_id: "R2", nivel: "Bajo" },
      { tratamiento_id: "R1", nivel: "Crítico" },
    ]);
    expect(m.get("R1")?.nivel).toBe("Alto");
    expect(m.size).toBe(2);
  });
});

describe("leerFiltrosKpis y filtrarFilasKpi", () => {
  it("ignora valores desconocidos y fechas inválidas", () => {
    expect(leerFiltrosKpis(new URLSearchParams("estado=Otro&riesgo=Extremo&desde=2026-13-40&area="))).toEqual({
      area: undefined,
      estado: undefined,
      riesgo: undefined,
      desde: undefined,
      hasta: undefined,
    });
  });

  it("filtra por área, estado, nivel residual y rango de fechas (días de Santiago, hasta inclusive)", () => {
    const filas = [
      fila("R1", { residual: "Alto", created_at: new Date("2026-03-10T23:00:00Z") }),
      fila("R2", { residual: "Bajo", area_propietaria_id: "AREA-2" }),
      fila("R3", { residual: "Alto", estado_registro: "Borrador" }),
      fila("R4", { residual: "Alto", created_at: new Date("2026-03-11T04:00:00Z") }), // 01:00 del 11 en Santiago: fuera
      fila("R6", { residual: "Alto", created_at: new Date("2026-03-11T02:00:00Z") }), // 23:00 del 10 en Santiago: dentro
      fila("R7", { residual: "Alto", created_at: new Date("2026-03-01T02:00:00Z") }), // 23:00 del 28 feb en Santiago: fuera
    ];
    const f = leerFiltrosKpis(new URLSearchParams("area=AREA-1&estado=Validado&riesgo=Alto&desde=2026-03-01&hasta=2026-03-10"));
    expect(filtrarFilasKpi(filas, f).map((r) => r.tratamiento_id)).toEqual(["R1", "R6"]);
  });
});

describe("calcularPanel (HU-23)", () => {
  const filas = [
    fila("R1", { residual: "Crítico", inherente: "Crítico", controles: 2, completitud: 80, aviso_vencimiento: aviso("VENCIDO"), fecha_vencimiento: dia("2026-11-01") }),
    fila("R2", { residual: "Alto", completitud: 100, aviso_vencimiento: aviso("POR_VENCER"), fecha_vencimiento: dia("2026-12-01") }),
    fila("R3", { residual: "Bajo", completitud: 90 }),
    fila("R4", { completitud: 70 }), // vigente sin evaluar
    fila("R5", { estado_registro: "Borrador", residual: "Crítico", completitud: 40, aviso_vencimiento: aviso("VENCIDO") }),
  ];

  it("inventario sobre todos; riesgo y vencimientos solo sobre los vigentes (Validados)", () => {
    const p = calcularPanel(filas, [], HOY);
    expect(p.total).toBe(5);
    expect(p.por_estado.find((e) => e.estado === "Borrador")?.n).toBe(1);
    expect(p.por_estado.find((e) => e.estado === "Validado")?.n).toBe(4);
    expect(p.completitud_promedio).toBe(76); // (80+100+90+70+40)/5
    expect(p.vigentes).toBe(4);
    expect(p.por_nivel).toEqual([
      { nivel: "Bajo", n: 1 },
      { nivel: "Medio", n: 0 },
      { nivel: "Alto", n: 1 },
      { nivel: "Crítico", n: 1 },
      { nivel: "Sin evaluar", n: 1 },
    ]);
    expect(p.altos_criticos).toBe(2);
    expect(p.residual_promedio).toBe("Alto"); // (3+2+0)/3 = 1.67 → 2
    expect(p.consolidado.map((r) => r.tratamiento_id)).toEqual(["R1", "R2", "R3", "R4"]);
    expect(p.vencimientos.map((r) => r.tratamiento_id)).toEqual(["R1", "R2"]);
  });

  it("acciones no completadas de los RAT filtrados, vencidas primero", () => {
    const p = calcularPanel(filas.slice(0, 2), [
      accion("A1", "R1", "PENDIENTE", "2026-12-10"),
      accion("A2", "R2", "EN_CURSO", "2026-11-01"),
      accion("A3", "R1", "COMPLETADO", "2026-01-01"),
      accion("A4", "R9", "PENDIENTE", "2026-01-01"), // RAT fuera del filtro
    ], HOY);
    expect(p.acciones.pendientes).toBe(2);
    expect(p.acciones.vencidas).toBe(1);
    expect(p.acciones.lista.map((a) => [a.accion_mitigacion_id, a.vencida])).toEqual([["A2", true], ["A1", false]]);
  });

  it("sin datos: promedios no disponibles", () => {
    const p = calcularPanel([], [], HOY);
    expect(p.completitud_promedio).toBeNull();
    expect(p.residual_promedio).toBeNull();
    expect(p.total).toBe(0);
  });
});
