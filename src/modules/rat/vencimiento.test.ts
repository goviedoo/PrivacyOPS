import { describe, expect, it } from "vitest";
import { ESTADO } from "./dominios";
import { umbralesRat } from "../../lib/alertas-config";
import { ETIQUETA_VENCIMIENTO, avisoVencimiento, contarVencimientos, diasHastaVencimiento, estadoVencimiento, vencimientoRat } from "./vencimiento";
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

describe("vencimientoRat: solo la última revisión (sin conservación)", () => {
  it("sin ninguna fecha: no hay vencimiento", () => {
    expect(vencimientoRat({ fechaUltimaRevision: null })).toBeNull();
  });

  it("solo revisión: vence 12 meses después de la última revisión", () => {
    expect(vencimientoRat({ fechaUltimaRevision: "2025-12-01" })).toEqual(dia("2026-12-01"));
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
    expect(contarVencimientos(vencimientos, hoy, umbrales)).toEqual({ por_vencer: 1, por_vencer_urgentes: 1, vencidos: 2 });
  });

  it("lista vacía: ceros", () => {
    expect(contarVencimientos([], hoy, umbrales)).toEqual({ por_vencer: 0, por_vencer_urgentes: 0, vencidos: 0 });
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

describe("zona horaria: hoy es el día de calendario de Santiago", () => {
  it("21:30 de Santiago (00:30 UTC del día siguiente): vence hoy, no vencido", () => {
    const ahora = new Date("2026-11-26T00:30:00Z"); // 25 nov, 21:30 en Santiago (UTC-3)
    expect(diasHastaVencimiento(dia("2026-11-25"), ahora)).toBe(0);
    expect(avisoVencimiento(dia("2026-11-25"), ahora, umbrales)).toEqual({ estado: "POR_VENCER", dias: 0, umbral: 30, urgente: true });
    expect(estadoRevision("2025-11-25", ahora)).toBe("VIGENTE");
  });

  it("desde las 00:00 de Santiago del día siguiente: vencido", () => {
    const ahora = new Date("2026-11-26T03:00:00Z");
    expect(estadoVencimiento(dia("2026-11-25"), ahora, umbrales)).toBe("VENCIDO");
    expect(estadoRevision("2025-11-25", ahora)).toBe("VENCIDA");
  });

  it("invierno (UTC-4): 23:30 del día de vencimiento sigue vigente", () => {
    expect(diasHastaVencimiento(dia("2026-07-14"), new Date("2026-07-15T03:30:00Z"))).toBe(0);
    expect(diasHastaVencimiento(dia("2026-07-14"), new Date("2026-07-15T04:00:00Z"))).toBe(-1);
    expect(estadoRevision("2025-07-14", new Date("2026-07-15T03:30:00Z"))).toBe("VIGENTE");
  });

  it("días de cambio de horario (abril y septiembre)", () => {
    // 4 abr 2026, 23:30 en Santiago repetido tras atrasar el reloj (03:30 UTC del 5): sigue siendo el 4.
    expect(diasHastaVencimiento(dia("2026-04-04"), new Date("2026-04-05T03:30:00Z"))).toBe(0);
    expect(diasHastaVencimiento(dia("2026-04-04"), new Date("2026-04-05T04:00:00Z"))).toBe(-1);
    // 6 sep 2026: el día dura 23 h; a las 23:59 sigue siendo el 6.
    expect(diasHastaVencimiento(dia("2026-09-06"), new Date("2026-09-07T02:59:00Z"))).toBe(0);
    expect(diasHastaVencimiento(dia("2026-09-06"), new Date("2026-09-06T03:30:00Z"))).toBe(1); // 23:30 del 5
  });
});

describe("avisoVencimiento (HU-20 criterio 2: umbral alcanzado)", () => {
  // hoy = 2026-11-23 (mediodía en Santiago)
  const en = (d: number) => new Date(Date.UTC(2026, 10, 23 + d));

  it("12 días con [60, 30]: alcanza 30 (urgente); 45 días: alcanza 60", () => {
    expect(avisoVencimiento(en(12), hoy, umbrales)).toEqual({ estado: "POR_VENCER", dias: 12, umbral: 30, urgente: true });
    expect(avisoVencimiento(en(45), hoy, umbrales)).toEqual({ estado: "POR_VENCER", dias: 45, umbral: 60, urgente: false });
  });

  it("justo en un umbral", () => {
    expect(avisoVencimiento(en(30), hoy, umbrales)).toMatchObject({ umbral: 30, urgente: true });
    expect(avisoVencimiento(en(31), hoy, umbrales)).toMatchObject({ umbral: 60, urgente: false });
    expect(avisoVencimiento(en(60), hoy, umbrales)).toMatchObject({ estado: "POR_VENCER", umbral: 60 });
    expect(avisoVencimiento(en(61), hoy, umbrales)).toEqual({ estado: "VIGENTE", dias: 61, umbral: null, urgente: false });
  });

  it("0 días (vence hoy): umbral más estricto", () => {
    expect(avisoVencimiento(en(0), hoy, umbrales)).toEqual({ estado: "POR_VENCER", dias: 0, umbral: 30, urgente: true });
  });

  it("vencido: sin umbral, días negativos", () => {
    expect(avisoVencimiento(en(-3), hoy, umbrales)).toEqual({ estado: "VENCIDO", dias: -3, umbral: null, urgente: false });
  });

  it("sin fecha", () => {
    expect(avisoVencimiento(null, hoy, umbrales)).toEqual({ estado: "SIN_FECHA", dias: null, umbral: null, urgente: false });
  });

  it("umbrales personalizados y desordenados (ALERTA_RAT_UMBRALES)", () => {
    const propios = umbralesRat({ ALERTA_RAT_UMBRALES: "15,90, 45" });
    expect(avisoVencimiento(en(50), hoy, propios)).toMatchObject({ estado: "POR_VENCER", umbral: 90, urgente: false });
    expect(avisoVencimiento(en(40), hoy, propios)).toMatchObject({ umbral: 45, urgente: false });
    expect(avisoVencimiento(en(15), hoy, propios)).toMatchObject({ umbral: 15, urgente: true });
    expect(avisoVencimiento(en(10), hoy, [30, 90, 15])).toMatchObject({ umbral: 15, urgente: true });
    expect(avisoVencimiento(en(91), hoy, propios).estado).toBe("VIGENTE");
  });

  it("un solo umbral: todo lo que está por vencer es urgente", () => {
    expect(avisoVencimiento(en(20), hoy, [30])).toMatchObject({ umbral: 30, urgente: true });
  });

  it("el estado coincide siempre con estadoVencimiento (los filtros no cambian)", () => {
    for (const d of [-5, -1, 0, 1, 29, 30, 31, 59, 60, 61, 400]) {
      expect(avisoVencimiento(en(d), hoy, umbrales).estado).toBe(estadoVencimiento(en(d), hoy, umbrales));
    }
  });

  it("contarVencimientos separa los urgentes (umbral más estricto)", () => {
    expect(contarVencimientos([en(5), en(30), en(31), en(59), en(-1), null], hoy, umbrales)).toEqual({ por_vencer: 4, por_vencer_urgentes: 2, vencidos: 1 });
  });
});
