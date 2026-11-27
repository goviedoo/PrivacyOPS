import { describe, expect, it } from "vitest";
import { ESTADO } from "./dominios";
import { ETIQUETA_VENCIMIENTO, contarVencimientos, diasHastaVencimiento, estadoVencimiento, vencimientoRat } from "./vencimiento";
import { sumarMeses, vencimientoPorRevision, estadoRevision } from "./vigencia";

const hoy = new Date("2026-11-23T12:00:00Z");
const umbrales = [60, 30];
const dia = (s: string) => new Date(`${s}T00:00:00Z`);

describe("sumarMeses", () => {
  it("suma meses sin desbordar al mes siguiente", () => {
    expect(sumarMeses(dia("2025-01-31"), 1)).toEqual(dia("2025-02-28"));
    expect(sumarMeses(dia("2026-01-31"), 1)).toEqual(dia("2026-02-28"));
    expect(sumarMeses(dia("2024-02-29"), 12)).toEqual(dia("2025-02-28"));
  });

  it("mantiene el día cuando el mes destino lo tiene", () => {
    expect(sumarMeses(dia("2025-11-08"), 12)).toEqual(dia("2026-11-08"));
  });
});

describe("vencimientoPorRevision", () => {
  it("null sin fecha de revisión", () => {
    expect(vencimientoPorRevision(null)).toBeNull();
    expect(vencimientoPorRevision("no es fecha")).toBeNull();
  });

  it("última revisión + 12 meses por defecto", () => {
    expect(vencimientoPorRevision("2025-11-08")).toEqual(dia("2026-11-08"));
  });
});

describe("vencimientoRat: revisión y conservación", () => {
  it("sin ninguna fecha: no hay vencimiento", () => {
    expect(vencimientoRat({ fechaUltimaRevision: null })).toBeNull();
  });

  it("solo revisión: vence 12 meses después de la última revisión", () => {
    expect(vencimientoRat({ fechaUltimaRevision: "2025-12-01" })).toEqual(dia("2026-12-01"));
  });

  it("toma el más próximo: conservación antes que la revisión", () => {
    const v = vencimientoRat({ fechaUltimaRevision: "2025-12-01", fechaFinConservacion: dia("2026-06-30") });
    expect(v).toEqual(dia("2026-06-30"));
  });

  it("toma el más próximo: revisión antes que la conservación", () => {
    const v = vencimientoRat({ fechaUltimaRevision: "2025-12-01", fechaFinConservacion: dia("2030-01-01") });
    expect(v).toEqual(dia("2026-12-01"));
  });

  it("solo conservación: sin revisión, vence la conservación", () => {
    expect(vencimientoRat({ fechaUltimaRevision: null, fechaFinConservacion: dia("2027-03-15") })).toEqual(dia("2027-03-15"));
  });

  it("normaliza la conservación a su día (sin hora)", () => {
    const v = vencimientoRat({ fechaUltimaRevision: null, fechaFinConservacion: new Date("2027-03-15T18:30:00Z") });
    expect(v).toEqual(dia("2027-03-15"));
  });

  it("sin conservación calculable (texto libre del modelo), el cálculo depende solo de la revisión", () => {
    expect(vencimientoRat({ fechaUltimaRevision: "2026-01-10" })).toEqual(vencimientoRat({ fechaUltimaRevision: "2026-01-10", fechaFinConservacion: null }));
  });
});

describe("diasHastaVencimiento", () => {
  it("cuenta días de calendario: positivo, cero y negativo", () => {
    expect(diasHastaVencimiento(dia("2026-12-01"), hoy)).toBe(8);
    expect(diasHastaVencimiento(dia("2026-11-23"), hoy)).toBe(0);
    expect(diasHastaVencimiento(dia("2026-11-22"), hoy)).toBe(-1);
  });
  it("el día es el de Chile: 26 nov 22:30 en Santiago vence hoy el 26, y el 25 ya venció", () => {
    const noche = new Date("2026-11-27T01:30:00Z");
    expect(diasHastaVencimiento(dia("2026-11-26"), noche)).toBe(0);
    expect(diasHastaVencimiento(dia("2026-11-25"), noche)).toBe(-1);
  });
});

describe("estadoVencimiento (HU-20: Por vencer / Vencido)", () => {
  it("sin fecha: SIN_FECHA", () => {
    expect(estadoVencimiento(null, hoy, umbrales)).toBe("SIN_FECHA");
  });

  it("fuera de la ventana de aviso: VIGENTE", () => {
    expect(estadoVencimiento(dia("2027-01-23"), hoy, umbrales)).toBe("VIGENTE"); // 61 días
  });

  it("dentro del umbral más amplio (60 días, incluido): POR_VENCER", () => {
    expect(estadoVencimiento(dia("2027-01-22"), hoy, umbrales)).toBe("POR_VENCER"); // 60 días
    expect(estadoVencimiento(dia("2027-01-21"), hoy, umbrales)).toBe("POR_VENCER"); // 59 días
    expect(estadoVencimiento(dia("2026-12-23"), hoy, umbrales)).toBe("POR_VENCER"); // 30 días
  });

  it("vence hoy: sigue por vencer, no vencido", () => {
    expect(estadoVencimiento(dia("2026-11-23"), hoy, umbrales)).toBe("POR_VENCER");
  });

  it("el día después del último día: VENCIDO", () => {
    expect(estadoVencimiento(dia("2026-11-22"), hoy, umbrales)).toBe("VENCIDO");
  });

  it("sin umbrales configurados no hay ventana de aviso", () => {
    expect(estadoVencimiento(dia("2026-11-30"), hoy, [])).toBe("VIGENTE");
    expect(estadoVencimiento(dia("2026-11-01"), hoy, [])).toBe("VENCIDO");
  });
});

describe("contarVencimientos", () => {
  it("cuenta por vencer y vencidos, ignorando sin fecha y vigentes", () => {
    const vencimientos = [dia("2026-11-30"), dia("2026-11-01"), dia("2027-06-01"), null, dia("2026-11-22")];
    expect(contarVencimientos(vencimientos, hoy, umbrales)).toEqual({ por_vencer: 1, vencidos: 2 });
  });

  it("lista vacía: ceros", () => {
    expect(contarVencimientos([], hoy, umbrales)).toEqual({ por_vencer: 0, vencidos: 0 });
  });
});

describe("etiquetas derivadas no son estados del RAT", () => {
  it("las etiquetas de vencimiento no coinciden con ningún estado persistido", () => {
    const estados = Object.values(ESTADO) as string[];
    for (const etiqueta of Object.values(ETIQUETA_VENCIMIENTO)) {
      expect(estados).not.toContain(etiqueta);
    }
  });

  it("muestra Por vencer y Vencido con el texto de la historia", () => {
    expect(ETIQUETA_VENCIMIENTO.POR_VENCER).toBe("Por vencer");
    expect(ETIQUETA_VENCIMIENTO.VENCIDO).toBe("Vencido");
  });

  it("la revisión vencida sigue la misma regla que las etiquetas (día de vencimiento incluido)", () => {
    const fecha = "2025-11-23"; // vence 2026-11-23: hoy todavía es vigente, mañana no
    expect(estadoRevision(fecha, hoy)).toBe("VIGENTE");
    expect(estadoVencimiento(vencimientoRat({ fechaUltimaRevision: fecha }), hoy, umbrales)).toBe("POR_VENCER");
    expect(estadoRevision(fecha, new Date("2026-11-24T12:00:00Z"))).toBe("VENCIDA");
    expect(estadoVencimiento(vencimientoRat({ fechaUltimaRevision: fecha }), new Date("2026-11-24T12:00:00Z"), umbrales)).toBe("VENCIDO");
  });
});
