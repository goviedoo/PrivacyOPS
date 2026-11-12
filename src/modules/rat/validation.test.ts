import { describe, expect, it } from "vitest";
import { parseFecha, validarRat } from "./validation";

const base = {
  proceso: "Nómina",
  actividad: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  areaPropietaria: "RRHH",
  finalidadId: 1,
  categoriaTitularId: 2,
  categoriaDatoMaxId: 3,
  origenDatos: "TITULAR",
  medioInformacion: "CLAUSULA_CONTRACTUAL",
};
const revision = {
  baseLicitudConfirmada: "CONTRATO_PRECONTRACTUAL",
  fundamentoLicitud: "Art. 13 c",
  plazoConservacionConfirmado: "5 años",
  canalDerechos: "correo",
};
const aprobado = { evidenciaLicitud: "contrato firmado", validadoPorCargo: "DPO", fechaUltimaRevision: "2026-10-01" };

describe("validarRat", () => {
  it("BORRADOR: exige sólo los campos de creación", () => {
    expect(Object.keys(validarRat({}, "BORRADOR")).sort()).toEqual(
      ["actividad", "areaPropietaria", "categoriaDatoMaxId", "categoriaTitularId", "descripcion", "finalidadId", "medioInformacion", "origenDatos", "proceso"],
    );
    expect(validarRat({ ...base }, "BORRADOR")).toEqual({});
  });

  it("EN_REVISION: agrega licitud, plazo y canal", () => {
    const e = validarRat(base, "EN_REVISION");
    expect(Object.keys(e).sort()).toEqual(["baseLicitudConfirmada", "canalDerechos", "fundamentoLicitud", "plazoConservacionConfirmado"]);
    expect(validarRat({ ...base, ...revision }, "EN_REVISION")).toEqual({});
  });

  it("APROBADO: agrega evidencia, cargo y fecha de revisión", () => {
    const e = validarRat({ ...base, ...revision }, "APROBADO");
    expect(Object.keys(e).sort()).toEqual(["evidenciaLicitud", "fechaUltimaRevision", "validadoPorCargo"]);
    expect(validarRat({ ...base, ...revision, ...aprobado }, "APROBADO")).toEqual({});
  });

  it("texto sólo con espacios cuenta como vacío", () => {
    expect(validarRat({ ...base, proceso: "   " }, "BORRADOR")).toEqual({ proceso: "Obligatorio" });
  });

  it("valida enums y fecha", () => {
    const e = validarRat({ ...base, origenDatos: "MARCIANO", fechaUltimaRevision: "2026-02-30" }, "BORRADOR");
    expect(e).toEqual({ origenDatos: "Valor no válido", fechaUltimaRevision: "Fecha no válida" });
  });
});

describe("parseFecha", () => {
  it("acepta YYYY-MM-DD y Date; rechaza fechas inexistentes", () => {
    expect(parseFecha("2026-10-01")?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(parseFecha(new Date("2026-10-01T00:00:00Z"))).not.toBeNull();
    expect(parseFecha("2026-02-30")).toBeNull();
    expect(parseFecha("01/10/2026")).toBeNull();
  });
});
