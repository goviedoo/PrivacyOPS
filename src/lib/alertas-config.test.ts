import { describe, expect, it } from "vitest";
import {
  ALERTA_ARCO_UMBRALES_DEFECTO,
  enVentanaDeAviso,
  leerUmbrales,
  plazoArcoDias,
  umbralesArco,
  umbralesRat,
} from "./alertas-config";

describe("alertas-config", () => {
  it("usa los defectos del MVP cuando no hay variables de entorno", () => {
    expect(plazoArcoDias({})).toBe(30);
    expect(umbralesArco({})).toEqual([7, 3, 1]);
    expect(umbralesRat({})).toEqual([60, 30]);
  });

  it("lee el plazo y los umbrales configurados", () => {
    expect(plazoArcoDias({ PLAZO_ARCO_DIAS: "45" })).toBe(45);
    expect(umbralesArco({ ALERTA_ARCO_UMBRALES: "2, 10,2" })).toEqual([10, 2]);
  });

  it("cae al defecto ante valores inválidos", () => {
    expect(plazoArcoDias({ PLAZO_ARCO_DIAS: "abc" })).toBe(30);
    expect(plazoArcoDias({ PLAZO_ARCO_DIAS: "0" })).toBe(30);
    expect(plazoArcoDias({ PLAZO_ARCO_DIAS: "-5" })).toBe(30);
    expect(umbralesArco({ ALERTA_ARCO_UMBRALES: "x,y" })).toEqual([...ALERTA_ARCO_UMBRALES_DEFECTO]);
    expect(leerUmbrales("", [1])).toEqual([1]);
  });

  it("detecta la ventana de aviso con el umbral más amplio", () => {
    expect(enVentanaDeAviso(7, [7, 3, 1])).toBe(true);
    expect(enVentanaDeAviso(8, [7, 3, 1])).toBe(false);
    expect(enVentanaDeAviso(0, [])).toBe(false);
  });
});
