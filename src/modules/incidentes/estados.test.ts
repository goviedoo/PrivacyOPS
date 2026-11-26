import { describe, expect, it } from "vitest";
import { estadoTrasEvaluar, siguientesEstados, transicionar } from "./estados";
import type { ErrorDominio } from "../rat/errors";

const codigo = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as ErrorDominio).codigo;
  }
  return "sin error";
};

describe("estados del incidente", () => {
  it("Abierto → En evaluación sin motivo", () => {
    expect(transicionar("ABIERTO", "EN_EVALUACION")).toEqual({ de: "ABIERTO", a: "EN_EVALUACION", motivo: null });
  });

  it("cerrar exige resumen y solo desde En mitigación; reabrir exige justificación", () => {
    expect(codigo(() => transicionar("EN_MITIGACION", "CERRADO", "  "))).toBe("MOTIVO_REQUERIDO");
    expect(transicionar("EN_MITIGACION", "CERRADO", " ok ").motivo).toBe("ok");
    expect(codigo(() => transicionar("EN_EVALUACION", "CERRADO", "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar("ABIERTO", "CERRADO", "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar("CERRADO", "EN_EVALUACION"))).toBe("MOTIVO_REQUERIDO");
    expect(transicionar("CERRADO", "EN_EVALUACION", "nuevo hallazgo").a).toBe("EN_EVALUACION");
  });

  it("En evaluación → En mitigación solo al evaluar, no como transición manual", () => {
    expect(codigo(() => transicionar("EN_EVALUACION", "EN_MITIGACION"))).toBe("TRANSICION_INVALIDA");
    expect(estadoTrasEvaluar("EN_EVALUACION")).toBe("EN_MITIGACION");
    expect(estadoTrasEvaluar("EN_MITIGACION")).toBe("EN_MITIGACION");
    expect(codigo(() => estadoTrasEvaluar("ABIERTO"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => estadoTrasEvaluar("CERRADO"))).toBe("TRANSICION_INVALIDA");
  });

  it("estado desconocido no tiene transiciones", () => {
    expect(siguientesEstados("OTRO")).toEqual([]);
    expect(codigo(() => transicionar("OTRO", "CERRADO", "x"))).toBe("TRANSICION_INVALIDA");
  });
});
