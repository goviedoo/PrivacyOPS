import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASES, BASE_INFO, SUBTABLA_DE_BASE, TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE, sugerirBase, validarLicitud, type Base } from "./licitud-reglas";

// Ejemplos de logica-sugerencia-base-licitud.md §6. Las bases por finalidad vienen de cat_finalidad_base;
// aquí se fijan a mano para probar solo el motor de reglas.
const F01 = { nombre: "Gestión de nómina y remuneraciones", admiteExcepcionSensible: true, bases: ["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"] as Base[] };
const F09 = { nombre: "Marketing directo y publicidad", admiteExcepcionSensible: false, bases: ["CONSENTIMIENTO"] as Base[] };
const F22 = { nombre: "Otra finalidad (definir)", admiteExcepcionSensible: false, bases: ["PENDIENTE_INFORMAR"] as Base[] };
const NO_NNA = { vulnerable: false };
const PERSONAL = { tipo: "Personal" };

describe("sugerirBase (§6 ejemplos)", () => {
  it("F01 Nómina con trabajador y dato de salud: regla 3, admite excepción", () => {
    expect(sugerirBase({ finalidad: F01, titular: NO_NNA, categoriaDato: { tipo: "Sensible" } }))
      .toEqual(["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"]);
  });
  it("F09 Marketing con cliente y dato de salud: regla 2, el usuario elige", () => {
    expect(sugerirBase({ finalidad: F09, titular: NO_NNA, categoriaDato: { tipo: "Sensible" } }))
      .toEqual(["CONSENTIMIENTO_SENSIBLE", "EXCEPCION_SENSIBLE"]);
  });
  it("F09 Marketing con geolocalización (Especial): no activa regla 2", () => {
    expect(sugerirBase({ finalidad: F09, titular: NO_NNA, categoriaDato: { tipo: "Especial" } }))
      .toEqual(["CONSENTIMIENTO"]);
  });
  it("F09 Marketing con NNA: regla 1, gana sobre todo", () => {
    expect(sugerirBase({ finalidad: F09, titular: { vulnerable: true }, categoriaDato: PERSONAL }))
      .toEqual(["NNA_REPRESENTANTE"]);
  });
  it("F22 Otra finalidad: queda pendiente de informar", () => {
    expect(sugerirBase({ finalidad: F22, titular: NO_NNA, categoriaDato: PERSONAL })).toEqual(["PENDIENTE_INFORMAR"]);
  });
});

describe("sugerirBase (reglas generales)", () => {
  it("regla 0: sin finalidad no hay sugerencia", () => {
    expect(sugerirBase({ finalidad: null, titular: NO_NNA, categoriaDato: PERSONAL })).toEqual([]);
  });
  it("regla 1 gana sobre la sensible (NNA + dato sensible en finalidad que no admite excepción)", () => {
    expect(sugerirBase({ finalidad: F09, titular: { vulnerable: true }, categoriaDato: { tipo: "Sensible" } }))
      .toEqual(["NNA_REPRESENTANTE"]);
  });
  it("la lista de tipos que activan la regla 2 se puede cambiar sin tocar la lógica (H1)", () => {
    const e = { finalidad: F09, titular: NO_NNA, categoriaDato: { tipo: "Especial" } };
    expect(sugerirBase(e, ["Sensible", "Especial"])).toEqual(["CONSENTIMIENTO_SENSIBLE", "EXCEPCION_SENSIBLE"]);
    expect(TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE).toEqual(["Sensible"]);
  });
});

describe("catálogo y subtablas", () => {
  it("cada base del código está definida en el seed SQL (db/02-seed.sql)", () => {
    const seed = readFileSync(join(__dirname, "../../../db/02-seed.sql"), "utf8");
    for (const base of BASES) expect(seed, base).toContain(`'${base}'`);
  });
  it("toda base no pendiente tiene subtabla; las pendientes no", () => {
    for (const [base, info] of Object.entries(BASE_INFO) as [Base, { pendiente: boolean }][]) {
      expect(SUBTABLA_DE_BASE[base] === null, base).toBe(info.pendiente);
    }
  });
});

describe("validarLicitud", () => {
  it("pide solo los campos de la subtabla de la base", () => {
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", {})).toEqual({ contrato_ref: "Obligatorio" });
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", { contrato_ref: "  " })).toEqual({ contrato_ref: "Obligatorio" });
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", { contrato_ref: "Contrato TC" })).toEqual({});
  });
  it("consentimiento exige forma y referencia de evidencia", () => {
    expect(Object.keys(validarLicitud("CONSENTIMIENTO", {})).sort()).toEqual(["forma_obtencion", "registro_evidencia_ref"]);
  });
  it("una base pendiente no se puede confirmar", () => {
    expect(validarLicitud("PENDIENTE_VALIDAR", {})).toHaveProperty("cat_base_licitud_id");
  });
});
