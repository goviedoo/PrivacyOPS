import { describe, expect, it } from "vitest";
import { ESTADOS_ARCO, puedeTransicionar, siguientesEstados } from "./estados";

describe("transiciones de estado ARCO", () => {
  it("Recibida puede pasar a En proceso o Rechazada", () => {
    expect(siguientesEstados("RECIBIDA")).toEqual(["EN_PROCESO", "RECHAZADA"]);
  });

  it("el flujo feliz llega a Cerrada; Cerrada es el único estado terminal", () => {
    expect(puedeTransicionar("RECIBIDA", "EN_PROCESO")).toBe(true);
    expect(puedeTransicionar("EN_PROCESO", "RESPONDIDA")).toBe(true);
    expect(puedeTransicionar("RESPONDIDA", "CERRADA")).toBe(true);
    expect(siguientesEstados("CERRADA")).toEqual([]);
  });

  it("Rechazada puede cerrarse (mockup) y no vuelve atrás", () => {
    expect(siguientesEstados("RECHAZADA")).toEqual(["CERRADA"]);
    expect(puedeTransicionar("RECHAZADA", "EN_PROCESO")).toBe(false);
  });

  it("no permite saltos ni retrocesos", () => {
    expect(puedeTransicionar("RECIBIDA", "RESPONDIDA")).toBe(false);
    expect(puedeTransicionar("RESPONDIDA", "EN_PROCESO")).toBe(false);
    expect(puedeTransicionar("RECIBIDA", "RECIBIDA")).toBe(false);
    expect(puedeTransicionar("DESCONOCIDO", "CERRADA")).toBe(false);
  });

  it("todo estado tiene entrada en el mapa", () => {
    for (const e of ESTADOS_ARCO) expect(Array.isArray(siguientesEstados(e))).toBe(true);
  });
});
