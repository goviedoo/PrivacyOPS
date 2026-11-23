import { describe, expect, it } from "vitest";
import { esFechaIso, finDiaSantiago, inicioDiaSantiago } from "./fecha";

describe("esFechaIso", () => {
  it("acepta fechas existentes YYYY-MM-DD", () => {
    expect(esFechaIso("2026-11-23")).toBe(true);
    expect(esFechaIso("2024-02-29")).toBe(true);
  });

  it("rechaza fechas inexistentes (2026-02-31 no existe, aunque JS la desplace)", () => {
    expect(esFechaIso("2026-02-31")).toBe(false);
    expect(esFechaIso("2026-02-29")).toBe(false);
    expect(esFechaIso("2026-04-31")).toBe(false);
    expect(esFechaIso("2026-13-01")).toBe(false);
    expect(esFechaIso("2026-00-10")).toBe(false);
  });

  it("rechaza otras formas y tipos", () => {
    expect(esFechaIso("2026-1-01")).toBe(false);
    expect(esFechaIso("23/11/2026")).toBe(false);
    expect(esFechaIso("2026-11-23T00:00:00Z")).toBe(false);
    expect(esFechaIso("")).toBe(false);
    expect(esFechaIso(undefined)).toBe(false);
    expect(esFechaIso(20261123)).toBe(false);
  });
});

describe("inicioDiaSantiago / finDiaSantiago", () => {
  it("día en horario de verano de Chile (UTC-3): inicio 03:00 UTC, fin 02:59:59.999 UTC del día siguiente", () => {
    expect(inicioDiaSantiago("2026-11-23")?.toISOString()).toBe("2026-11-23T03:00:00.000Z");
    expect(finDiaSantiago("2026-11-23")?.toISOString()).toBe("2026-11-24T02:59:59.999Z");
  });

  it("día en horario de invierno (UTC-4): inicio 04:00 UTC", () => {
    expect(inicioDiaSantiago("2026-07-01")?.toISOString()).toBe("2026-07-01T04:00:00.000Z");
    expect(finDiaSantiago("2026-07-01")?.toISOString()).toBe("2026-07-02T03:59:59.999Z");
  });

  it("el fin del día cubre un instante de la tarde en Santiago (22:00 hora local = 01:00 UTC del día siguiente)", () => {
    const tarde = new Date("2026-11-24T01:00:00.000Z"); // 2026-11-23 22:00 en Santiago
    expect(tarde.getTime()).toBeLessThanOrEqual(finDiaSantiago("2026-11-23")!.getTime());
    expect(tarde.getTime()).toBeGreaterThan(inicioDiaSantiago("2026-11-23")!.getTime());
  });

  it("fecha inválida: null", () => {
    expect(inicioDiaSantiago("2026-02-31")).toBeNull();
    expect(finDiaSantiago("2026-02-31")).toBeNull();
    expect(inicioDiaSantiago("no-es-fecha")).toBeNull();
  });
});
