import { describe, expect, it } from "vitest";
import { crearLimiteIntentos } from "./limite-intentos";

describe("límite de intentos", () => {
  it("bloquea al llegar al máximo dentro de la ventana y libera al vencer", () => {
    const l = crearLimiteIntentos(3, 1000);
    l.fallo("ip", 0);
    l.fallo("ip", 100);
    expect(l.bloqueado("ip", 200)).toBe(false);
    l.fallo("ip", 300);
    expect(l.bloqueado("ip", 400)).toBe(true);
    expect(l.bloqueado("otra", 400)).toBe(false);
    expect(l.bloqueado("ip", 1100)).toBe(false); // el primer fallo salió de la ventana
  });
});
