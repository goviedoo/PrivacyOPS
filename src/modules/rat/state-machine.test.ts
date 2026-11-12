import { describe, expect, it } from "vitest";
import { estadoAlEditar, transicionar } from "./state-machine";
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
  it("permite BORRADOR→EN_REVISION, EN_REVISION→APROBADO sin motivo", () => {
    expect(transicionar("BORRADOR", "EN_REVISION")).toEqual({ de: "BORRADOR", a: "EN_REVISION", motivo: null });
    expect(transicionar("EN_REVISION", "APROBADO")).toMatchObject({ de: "EN_REVISION", a: "APROBADO" });
  });

  it("exige motivo al volver a BORRADOR y a DESACTIVADO, y lo recorta", () => {
    expect(codigo(() => transicionar("EN_REVISION", "BORRADOR"))).toBe("MOTIVO_REQUERIDO");
    expect(codigo(() => transicionar("EN_REVISION", "BORRADOR", "   "))).toBe("MOTIVO_REQUERIDO");
    expect(codigo(() => transicionar("APROBADO", "DESACTIVADO", null))).toBe("MOTIVO_REQUERIDO");
    expect(transicionar("APROBADO", "DESACTIVADO", "  baja  ").motivo).toBe("baja");
  });

  it("rechaza transiciones fuera de SPEC §3", () => {
    expect(codigo(() => transicionar("BORRADOR", "APROBADO"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar("BORRADOR", "DESACTIVADO", "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar("DESACTIVADO", "BORRADOR", "x"))).toBe("TRANSICION_INVALIDA");
    expect(codigo(() => transicionar("APROBADO", "BORRADOR", "x"))).toBe("TRANSICION_INVALIDA");
  });
});

describe("estadoAlEditar", () => {
  it("BORRADOR y EN_REVISION siguen igual; APROBADO vuelve a EN_REVISION", () => {
    expect(estadoAlEditar("BORRADOR")).toBe("BORRADOR");
    expect(estadoAlEditar("EN_REVISION")).toBe("EN_REVISION");
    expect(estadoAlEditar("APROBADO")).toBe("EN_REVISION");
  });

  it("DESACTIVADO no es editable", () => {
    expect(codigo(() => estadoAlEditar("DESACTIVADO"))).toBe("NO_EDITABLE");
  });
});
