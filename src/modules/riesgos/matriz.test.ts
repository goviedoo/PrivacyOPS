import { describe, expect, it } from "vitest";
import { NIVELES, esNivel, nivelDeMatriz } from "./matriz";

describe("matriz de riesgo", () => {
  it("reproduce la matriz del mockup", () => {
    // filas = impacto (Crítico → Bajo), columnas = probabilidad (Bajo → Crítico)
    const esperado = [
      ["Alto", "Crítico", "Crítico", "Crítico"],
      ["Medio", "Alto", "Crítico", "Crítico"],
      ["Bajo", "Medio", "Alto", "Crítico"],
      ["Bajo", "Bajo", "Medio", "Alto"],
    ];
    const impactos = [...NIVELES].reverse();
    impactos.forEach((imp, i) => NIVELES.forEach((prob, j) => expect(nivelDeMatriz(prob, imp)).toBe(esperado[i][j])));
  });
  it("esNivel rechaza valores fuera del catálogo", () => {
    expect(esNivel("Alto")).toBe(true);
    expect(esNivel("Critico")).toBe(false);
    expect(esNivel(undefined)).toBe(false);
  });
});
