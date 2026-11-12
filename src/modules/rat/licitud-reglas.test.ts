import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { BASE_INFO, FINALIDAD_BASES, SUBTABLA_DE_BASE, TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE, sugerirBase, validarLicitud, type Base } from "./licitud-reglas";

// Ejemplos de logica-sugerencia-base-licitud.md §6.
const fin = (nombre: string) => ({ nombre, admiteExcepcionSensible: FINALIDAD_ADMITE[nombre] ?? false, bases: FINALIDAD_BASES[nombre] });
const FINALIDAD_ADMITE: Record<string, boolean> = {
  "Gestión de nómina y remuneraciones": true,
  "Marketing directo y publicidad": false,
  "Otra finalidad (definir)": false,
};
const NO_NNA = { vulnerable: false };
const PERSONAL = { tipo: "PERSONAL" };

describe("sugerirBase (§6 ejemplos)", () => {
  it("F01 Nómina con trabajador y dato de salud: regla 3, admite excepción", () => {
    expect(sugerirBase({ finalidad: fin("Gestión de nómina y remuneraciones"), titular: NO_NNA, categoriaDato: { tipo: "SENSIBLE" } }))
      .toEqual(["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"]);
  });
  it("F09 Marketing con cliente y dato de salud: regla 2, el usuario elige", () => {
    expect(sugerirBase({ finalidad: fin("Marketing directo y publicidad"), titular: NO_NNA, categoriaDato: { tipo: "SENSIBLE" } }))
      .toEqual(["CONSENTIMIENTO_SENSIBLE", "EXCEPCION_SENSIBLE"]);
  });
  it("F09 Marketing con geolocalización (Especial): no activa regla 2", () => {
    expect(sugerirBase({ finalidad: fin("Marketing directo y publicidad"), titular: NO_NNA, categoriaDato: { tipo: "ESPECIAL" } }))
      .toEqual(["CONSENTIMIENTO"]);
  });
  it("F09 Marketing con NNA: regla 1, gana sobre todo", () => {
    expect(sugerirBase({ finalidad: fin("Marketing directo y publicidad"), titular: { vulnerable: true }, categoriaDato: { tipo: "PERSONAL" } }))
      .toEqual(["NNA_REPRESENTANTE"]);
  });
  it("F22 Otra finalidad: queda pendiente de informar", () => {
    expect(sugerirBase({ finalidad: fin("Otra finalidad (definir)"), titular: NO_NNA, categoriaDato: PERSONAL }))
      .toEqual(["PENDIENTE_INFORMAR"]);
  });
});

describe("sugerirBase (reglas generales)", () => {
  it("regla 0: sin finalidad no hay sugerencia", () => {
    expect(sugerirBase({ finalidad: null, titular: NO_NNA, categoriaDato: PERSONAL })).toEqual([]);
  });
  it("regla 1 gana sobre la sensible (NNA + dato de salud en finalidad que no admite excepción)", () => {
    expect(sugerirBase({ finalidad: fin("Marketing directo y publicidad"), titular: { vulnerable: true }, categoriaDato: { tipo: "SENSIBLE" } }))
      .toEqual(["NNA_REPRESENTANTE"]);
  });
  it("la lista de tipos que activan la regla 2 se puede cambiar sin tocar la lógica (H1)", () => {
    const e = { finalidad: fin("Marketing directo y publicidad"), titular: NO_NNA, categoriaDato: { tipo: "ESPECIAL" } };
    expect(sugerirBase(e, ["SENSIBLE", "ESPECIAL"])).toEqual(["CONSENTIMIENTO_SENSIBLE", "EXCEPCION_SENSIBLE"]);
    expect(TIPOS_QUE_ACTIVAN_REGLA_SENSIBLE).toEqual(["SENSIBLE"]);
  });
});

describe("catálogo y subtablas", () => {
  it("cubre las 22 finalidades del catálogo importado", () => {
    const catalogo = JSON.parse(readFileSync(join(__dirname, "../../../scripts/data/catalogos.json"), "utf8"));
    const nombres = catalogo.finalidades.map((f: { nombre: string }) => f.nombre);
    expect(nombres).toHaveLength(22);
    for (const n of nombres) expect(FINALIDAD_BASES[n], n).toBeDefined();
  });
  it("toda base no pendiente tiene subtabla; las pendientes no", () => {
    for (const [base, info] of Object.entries(BASE_INFO) as [Base, { pendiente: boolean }][]) {
      expect(SUBTABLA_DE_BASE[base] === null, base).toBe(info.pendiente);
    }
  });
});

describe("validarLicitud", () => {
  it("pide solo los campos de la subtabla de la base", () => {
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", {})).toEqual({ contratoRef: "Obligatorio" });
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", { contratoRef: "  " })).toEqual({ contratoRef: "Obligatorio" });
    expect(validarLicitud("CONTRATO_PRECONTRACTUAL", { contratoRef: "Contrato TC" })).toEqual({});
  });
  it("consentimiento exige forma y evidencia", () => {
    expect(Object.keys(validarLicitud("CONSENTIMIENTO", {})).sort()).toEqual(["evidenciaRef", "formaObtencion"]);
  });
  it("una base pendiente no se puede confirmar", () => {
    expect(validarLicitud("PENDIENTE_VALIDAR", {})).toHaveProperty("baseLicitudConfirmada");
  });
});
