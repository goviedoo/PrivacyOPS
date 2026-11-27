import { describe, expect, it } from "vitest";
import { campoOculto, erroresCondicionales, esTipoSensible, limpiezaCondicional, motivosEipd, requeridosCondicionales } from "./condicionales";

const NORMAL = { categoriaSensible: false };
const SENSIBLE = { categoriaSensible: true };
// Respuestas que no activan ninguna regla.
const neutro = {
  transferencia_internacional: "No",
  intervienen_terceros: "No",
  decisiones_automatizadas: "NO",
  gran_escala: "NO",
  usa_ia: "NO",
};

describe("transferencia internacional", () => {
  it("Sí exige países y mecanismo, diciendo por qué", () => {
    expect(erroresCondicionales({ ...neutro, transferencia_internacional: "Sí" }, NORMAL)).toEqual({
      paises_destino: "Obligatorio: hay transferencia internacional",
      mecanismo_transferencia: "Obligatorio: hay transferencia internacional",
    });
  });

  it("Sí rechaza NO_APLICA y PENDIENTE como mecanismo", () => {
    for (const m of ["NO_APLICA", "PENDIENTE"]) {
      const e = erroresCondicionales({ ...neutro, transferencia_internacional: "Sí", paises_destino: "EE.UU.", mecanismo_transferencia: m }, NORMAL);
      expect(Object.keys(e)).toEqual(["mecanismo_transferencia"]);
      expect(e.mecanismo_transferencia).toMatch(/hay transferencia internacional/);
    }
  });

  it("Sí con países y mecanismo habilitante pasa", () => {
    const d = { ...neutro, transferencia_internacional: "Sí", paises_destino: "EE.UU.", mecanismo_transferencia: "GARANTIAS_CLAUSULAS" };
    expect(erroresCondicionales(d, NORMAL)).toEqual({});
  });

  it("Pendiente de informar y No no exigen nada", () => {
    expect(erroresCondicionales({ ...neutro, transferencia_internacional: "Pendiente de informar" }, NORMAL)).toEqual({});
    expect(erroresCondicionales({ ...neutro, mecanismo_transferencia: "PENDIENTE" }, NORMAL)).toEqual({});
  });

  it("solo espacios cuenta como vacío", () => {
    const e = erroresCondicionales({ ...neutro, transferencia_internacional: "Sí", paises_destino: "  ", mecanismo_transferencia: "GARANTIAS_CLAUSULAS" }, NORMAL);
    expect(e).toEqual({ paises_destino: "Obligatorio: hay transferencia internacional" });
  });
});

describe("encargados o destinatarios", () => {
  it("Sí exige encargados_destinatarios", () => {
    expect(erroresCondicionales({ ...neutro, intervienen_terceros: "Sí" }, NORMAL)).toEqual({
      encargados_destinatarios: "Obligatorio: intervienen encargados o destinatarios",
    });
    expect(erroresCondicionales({ ...neutro, intervienen_terceros: "Sí", encargados_destinatarios: "Proveedor de nómina" }, NORMAL)).toEqual({});
  });

  it("Pendiente de informar no exige nada", () => {
    expect(erroresCondicionales({ ...neutro, intervienen_terceros: "Pendiente de informar" }, NORMAL)).toEqual({});
  });
});

describe("EIPD (art. 15 ter)", () => {
  it("cada disparador exige referencia_eipd con su motivo", () => {
    const casos: [Record<string, unknown>, typeof NORMAL, string][] = [
      [{ decisiones_automatizadas: "SI" }, NORMAL, "Obligatorio: hay decisiones automatizadas o perfilamiento (art. 15 ter a)"],
      [{ gran_escala: "SI" }, NORMAL, "Obligatorio: el tratamiento es a gran escala (art. 15 ter b)"],
      [{}, SENSIBLE, "Obligatorio: se tratan datos sensibles o de categoría especial (art. 15 ter d)"],
      [{ usa_ia: "SI" }, NORMAL, "Obligatorio: usa IA o tecnología nueva (art. 15 ter, inciso 1)"],
    ];
    for (const [cambio, ctx, mensaje] of casos) {
      expect(erroresCondicionales({ ...neutro, ...cambio }, ctx)).toEqual({ referencia_eipd: mensaje });
    }
  });

  it("PENDIENTE no activa la regla", () => {
    const d = { ...neutro, decisiones_automatizadas: "PENDIENTE", gran_escala: "PENDIENTE", usa_ia: "PENDIENTE" };
    expect(motivosEipd(d, NORMAL)).toEqual([]);
    expect(erroresCondicionales(d, NORMAL)).toEqual({});
  });

  it("con referencia o justificación pasa", () => {
    expect(erroresCondicionales({ ...neutro, gran_escala: "SI", referencia_eipd: "EIPD-2026-03 v1.2" }, NORMAL)).toEqual({});
    expect(erroresCondicionales({ ...neutro, usa_ia: "SI", referencia_eipd: "No aplica: la IA solo clasifica correos internos" }, NORMAL)).toEqual({});
  });

  it("varios disparadores: el error y motivosEipd los listan todos", () => {
    const d = { ...neutro, gran_escala: "SI", usa_ia: "SI" };
    expect(motivosEipd(d, SENSIBLE)).toEqual([
      "el tratamiento es a gran escala (art. 15 ter b)",
      "se tratan datos sensibles o de categoría especial (art. 15 ter d)",
      "usa IA o tecnología nueva (art. 15 ter, inciso 1)",
    ]);
    expect(erroresCondicionales(d, SENSIBLE).referencia_eipd).toBe(
      "Obligatorio: el tratamiento es a gran escala (art. 15 ter b); se tratan datos sensibles o de categoría especial (art. 15 ter d); usa IA o tecnología nueva (art. 15 ter, inciso 1)",
    );
  });

  it("Sensible y Especial son datos sensibles; Personal no", () => {
    expect(esTipoSensible("Sensible")).toBe(true);
    expect(esTipoSensible("Especial")).toBe(true);
    expect(esTipoSensible("Personal")).toBe(false);
    expect(esTipoSensible(undefined)).toBe(false);
  });
});

describe("campos dependientes", () => {
  it("se ocultan solo con No", () => {
    for (const c of ["paises_destino", "mecanismo_transferencia"]) {
      expect(campoOculto(c, { transferencia_internacional: "No" })).toBe(true);
      expect(campoOculto(c, { transferencia_internacional: "Sí" })).toBe(false);
      expect(campoOculto(c, { transferencia_internacional: "Pendiente de informar" })).toBe(false);
      expect(campoOculto(c, {})).toBe(false);
    }
    expect(campoOculto("encargados_destinatarios", { intervienen_terceros: "No" })).toBe(true);
    expect(campoOculto("encargados_destinatarios", { intervienen_terceros: "Sí" })).toBe(false);
    expect(campoOculto("referencia_eipd", neutro)).toBe(false);
  });

  it("con No se limpian al guardar (mecanismo NO_APLICA)", () => {
    expect(limpiezaCondicional(neutro)).toEqual({ paises_destino: null, mecanismo_transferencia: "NO_APLICA", encargados_destinatarios: null });
    expect(limpiezaCondicional({ transferencia_internacional: "Sí", intervienen_terceros: "Pendiente de informar" })).toEqual({});
  });

  it("requeridosCondicionales da el motivo de cada campo obligatorio", () => {
    expect(requeridosCondicionales({ transferencia_internacional: "Sí", intervienen_terceros: "Sí", gran_escala: "SI" }, NORMAL)).toEqual({
      paises_destino: "hay transferencia internacional",
      mecanismo_transferencia: "hay transferencia internacional",
      encargados_destinatarios: "intervienen encargados o destinatarios",
      referencia_eipd: "el tratamiento es a gran escala (art. 15 ter b)",
    });
    expect(requeridosCondicionales(neutro, NORMAL)).toEqual({});
  });
});
