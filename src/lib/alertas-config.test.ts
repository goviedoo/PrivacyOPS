import { describe, expect, it } from "vitest";
import {
  ALERTA_ARCO_UMBRALES_DEFECTO,
  enVentanaDeAviso,
  umbralAlcanzado,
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

describe("umbralAlcanzado (HU-20 criterio 2: umbrales escalonados)", () => {
  it("el menor umbral configurado que sea ≥ días restantes", () => {
    expect(umbralAlcanzado(12, [60, 30])).toBe(30);
    expect(umbralAlcanzado(45, [60, 30])).toBe(60);
    expect(umbralAlcanzado(0, [60, 30])).toBe(30);
  });

  it("justo en un umbral: ese umbral", () => {
    expect(umbralAlcanzado(30, [60, 30])).toBe(30);
    expect(umbralAlcanzado(31, [60, 30])).toBe(60);
    expect(umbralAlcanzado(60, [60, 30])).toBe(60);
  });

  it("fuera de la ventana, vencido o sin umbrales: null", () => {
    expect(umbralAlcanzado(61, [60, 30])).toBeNull();
    expect(umbralAlcanzado(-1, [60, 30])).toBeNull();
    expect(umbralAlcanzado(5, [])).toBeNull();
  });

  it("no depende del orden: lista desordenada del entorno", () => {
    const umbrales = umbralesRat({ ALERTA_RAT_UMBRALES: "15, 90,45" });
    expect(umbrales).toEqual([90, 45, 15]);
    expect(umbralAlcanzado(40, umbrales)).toBe(45);
    expect(umbralAlcanzado(10, umbrales)).toBe(15);
    expect(umbralAlcanzado(10, [30, 90, 15, 60])).toBe(15);
  });
});
