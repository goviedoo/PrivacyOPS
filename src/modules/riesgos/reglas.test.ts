import { describe, expect, it } from "vitest";
import { accionVencida, nivelResidual, validarAccion, validarEvaluacion } from "./reglas";

describe("nivelResidual (regla provisional)", () => {
  it("baja un nivel con controles de al menos 2 tipos distintos", () => {
    expect(nivelResidual("Crítico", ["TECNICO", "CONTRACTUAL"])).toBe("Alto");
    expect(nivelResidual("Alto", ["TECNICO", "ORGANIZACIONAL", "TECNICO"])).toBe("Medio");
  });
  it("nunca baja de Bajo", () => {
    expect(nivelResidual("Bajo", ["TECNICO", "CONTRACTUAL", "ORGANIZACIONAL"])).toBe("Bajo");
  });
  it("con un solo tipo queda igual al inherente", () => {
    expect(nivelResidual("Alto", ["TECNICO", "TECNICO"])).toBe("Alto");
    expect(nivelResidual("Medio", [])).toBe("Medio");
  });
});

describe("accionVencida", () => {
  const hoy = new Date("2026-11-25T12:00:00Z");
  const termino = (d: string) => new Date(`${d}T00:00:00Z`);
  it("vencida si el término es anterior a hoy y no está completada", () => {
    expect(accionVencida({ fecha_termino: termino("2026-11-24"), estado: "PENDIENTE" }, hoy)).toBe(true);
    expect(accionVencida({ fecha_termino: termino("2026-11-24"), estado: "EN_CURSO" }, hoy)).toBe(true);
  });
  it("no vencida si vence hoy o después, o si está completada", () => {
    expect(accionVencida({ fecha_termino: termino("2026-11-25"), estado: "PENDIENTE" }, hoy)).toBe(false);
    expect(accionVencida({ fecha_termino: termino("2026-11-01"), estado: "COMPLETADO" }, hoy)).toBe(false);
  });
  it("el día es el de Chile: 26 nov 22:30 en Santiago (27 nov en UTC) no vence la del 26 y sí la del 25", () => {
    const noche = new Date("2026-11-27T01:30:00Z");
    expect(accionVencida({ fecha_termino: termino("2026-11-26"), estado: "PENDIENTE" }, noche)).toBe(false);
    expect(accionVencida({ fecha_termino: termino("2026-11-25"), estado: "PENDIENTE" }, noche)).toBe(true);
  });
});

describe("validarEvaluacion", () => {
  const ok = { probabilidad: "Alto", impacto: "Medio", controles: [{ tipo: "TECNICO", descripcion: " Cifrado " }] };
  it("acepta una evaluación válida y recorta textos; EIPD vacía queda null", () => {
    const r = validarEvaluacion({ ...ok, eipd_referencia: "  " });
    expect(r.errores).toEqual({});
    expect(r.datos.controles).toEqual([{ tipo: "TECNICO", descripcion: "Cifrado" }]);
    expect(r.datos.eipd_referencia).toBeNull();
  });
  it("exige niveles de la matriz y al menos un control con tipo y descripción", () => {
    expect(Object.keys(validarEvaluacion({ ...ok, probabilidad: "Muy alto", impacto: undefined }).errores).sort()).toEqual(["impacto", "probabilidad"]);
    expect(validarEvaluacion({ ...ok, controles: [] }).errores.controles).toBeDefined();
    expect(validarEvaluacion({ ...ok, controles: [{ tipo: "TECNICO", descripcion: "" }] }).errores.controles).toBeDefined();
    expect(validarEvaluacion({ ...ok, controles: [{ tipo: "OTRO", descripcion: "x" }] }).errores.controles).toBeDefined();
    expect(validarEvaluacion({ ...ok, controles: "x" }).errores.controles).toBeDefined();
  });
});

describe("validarAccion", () => {
  const ok = { descripcion: "Cifrar respaldos", responsable: "TI", fecha_inicio: "2026-11-01", fecha_termino: "2026-12-01" };
  it("acepta una acción válida y término igual al inicio", () => {
    expect(validarAccion(ok).errores).toEqual({});
    expect(validarAccion({ ...ok, fecha_termino: "2026-11-01" }).errores).toEqual({});
  });
  it("exige campos obligatorios, fechas válidas y término ≥ inicio", () => {
    expect(Object.keys(validarAccion({}).errores).sort()).toEqual(["descripcion", "fecha_inicio", "fecha_termino", "responsable"]);
    expect(validarAccion({ ...ok, fecha_inicio: "2026-02-31" }).errores.fecha_inicio).toBe("Fecha no válida");
    expect(validarAccion({ ...ok, fecha_termino: "2026-10-31" }).errores.fecha_termino).toMatch(/posterior/);
    expect(validarAccion({ ...ok, responsable: "x".repeat(121) }).errores.responsable).toMatch(/Máximo/);
  });
});

describe("accionVencida: hoy es el día de Santiago (HU-22, zona horaria)", () => {
  const termino = (d: string) => new Date(`${d}T00:00:00Z`);
  it("término hoy a las 22:00 de Santiago (ya es mañana en UTC): no vencida", () => {
    expect(accionVencida({ fecha_termino: termino("2026-11-25"), estado: "PENDIENTE" }, new Date("2026-11-26T01:00:00Z"))).toBe(false);
  });
  it("desde las 00:00 de Santiago del día siguiente: vencida", () => {
    expect(accionVencida({ fecha_termino: termino("2026-11-25"), estado: "PENDIENTE" }, new Date("2026-11-26T03:00:00Z"))).toBe(true);
  });
  it("invierno (UTC-4): a las 23:30 del día de término sigue sin vencer", () => {
    expect(accionVencida({ fecha_termino: termino("2026-07-14"), estado: "EN_CURSO" }, new Date("2026-07-15T03:30:00Z"))).toBe(false);
    expect(accionVencida({ fecha_termino: termino("2026-07-14"), estado: "EN_CURSO" }, new Date("2026-07-15T04:00:00Z"))).toBe(true);
  });
});
