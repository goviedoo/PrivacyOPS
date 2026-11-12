import { describe, expect, it } from "vitest";
import { estadoAlEditar, transicionar } from "./state-machine";
import { ESTADO } from "./dominios";
import { ErrorDominio } from "./errors";

const codigo = (fn: () => unknown) => {
  try {
    fn();
  } catch (e) {
    return (e as ErrorDominio).codigo;
  }
  return "sin error";
};

describe("transicionar", () => {
  it("permite Borrador→En revisión y En revisión→Validado sin motivo", () => {
    expect(transicionar(ESTADO.BORRADOR, ESTADO.EN_REVISION)).toEqual({ de: "Borrador", a: "En revisión (sin validar)", motivo: null });
    expect(transicionar(ESTADO.EN_REVISION, ESTADO.VALIDADO)).toMatchObject({ de: ESTADO.EN_REVISION, a: ESTADO.VALIDADO });
  });

  it("exige motivo al devolver a Borrador y al dar de baja, y lo recorta", () => {
    expect(codigo(() => transicionar(ESTADO.EN_REVISION, ESTADO.BORRADOR))).toBe("MOTIVO_REQUERIDO");
    expect(codigo(() => transicionar(ESTADO.EN_REVISION, ESTADO.BORRADOR, "   "))).toBe("MOTIVO_REQUERIDO");
    expect(codigo(() => transicionar(ESTADO.VALIDADO, ESTADO.DADO_DE_BAJA, null))).toBe("MOTIVO_REQUERIDO");
    expect(transicionar(ESTADO.VALIDADO, ESTADO.DADO_DE_BAJA, "  baja  ").motivo).toBe("baja");
  });

  it("rechaza transiciones fuera de SPEC §3", () => {
    expect(codigo(() => transicionar(ESTADO.BORRADOR, ESTADO.VALIDADO))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar(ESTADO.BORRADOR, ESTADO.DADO_DE_BAJA, "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar(ESTADO.DADO_DE_BAJA, ESTADO.BORRADOR, "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar(ESTADO.VALIDADO, ESTADO.BORRADOR, "x"))).toBe("TRANSICION_INVALIDA");
  });
});

describe("estadoAlEditar", () => {
  it("Borrador y En revisión siguen igual; Validado vuelve a En revisión", () => {
    expect(estadoAlEditar(ESTADO.BORRADOR)).toBe(ESTADO.BORRADOR);
    expect(estadoAlEditar(ESTADO.EN_REVISION)).toBe(ESTADO.EN_REVISION);
    expect(estadoAlEditar(ESTADO.VALIDADO)).toBe(ESTADO.EN_REVISION);
  });

  it("Dado de baja no es editable", () => {
    expect(codigo(() => estadoAlEditar(ESTADO.DADO_DE_BAJA))).toBe("NO_EDITABLE");
  });
});
