import { describe, expect, it } from "vitest";
import { PALABRAS_RAT, detalleVencimiento, textoVence } from "./texto";

describe("textoVence de un RAT (HU-20)", () => {
  it("días exactos hasta o desde el vencimiento", () => {
    expect(textoVence(12, PALABRAS_RAT)).toBe("Vence en 12 días");
    expect(textoVence(1, PALABRAS_RAT)).toBe("Vence mañana");
    expect(textoVence(0, PALABRAS_RAT)).toBe("Vence hoy");
    expect(textoVence(-1, PALABRAS_RAT)).toBe("Vencido ayer");
    expect(textoVence(-3, PALABRAS_RAT)).toBe("Vencido hace 3 días");
  });

  it("por defecto, palabras de una acción: vence / vencida", () => {
    expect(textoVence(3)).toBe("vence en 3 días");
    expect(textoVence(-1)).toBe("vencida ayer");
  });

  it("detalle: días cuando hay aviso, solo la fecha si está vigente", () => {
    expect(detalleVencimiento({ estado: "POR_VENCER", dias: 12 }, "9 dic 2026")).toBe("Vence en 12 días · 9 dic 2026");
    expect(detalleVencimiento({ estado: "VENCIDO", dias: -3 }, "24 nov 2026")).toBe("Vencido hace 3 días · 24 nov 2026");
    expect(detalleVencimiento({ estado: "VIGENTE", dias: 200 }, "19 oct 2027")).toBe("Vence 19 oct 2027");
  });
});
