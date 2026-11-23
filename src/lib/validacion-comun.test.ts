import { describe, expect, it } from "vitest";
import { normalizarCorreo, validarCorreo } from "./validacion-comun";

describe("validarCorreo", () => {
  it("acepta un correo con formato algo@dominio.tld", () => {
    expect(validarCorreo("ana@rat.local")).toBeNull();
    expect(validarCorreo("  ana@rat.local  ")).toBeNull();
  });

  it("vacío o no texto: Obligatorio", () => {
    expect(validarCorreo("")).toBe("Obligatorio");
    expect(validarCorreo("   ")).toBe("Obligatorio");
    expect(validarCorreo(undefined)).toBe("Obligatorio");
    expect(validarCorreo(42)).toBe("Obligatorio");
  });

  it("formato incorrecto o más de 255 caracteres: Correo no válido", () => {
    expect(validarCorreo("sinarroba.cl")).toBe("Correo no válido");
    expect(validarCorreo("a b@dominio.cl")).toBe("Correo no válido");
    expect(validarCorreo("a@b")).toBe("Correo no válido");
    expect(validarCorreo(`${"a".repeat(252)}@b.cl`)).toBe("Correo no válido");
  });
});

describe("normalizarCorreo", () => {
  it("quita espacios y pasa a minúsculas", () => {
    expect(normalizarCorreo("  Ana.Perez@RAT.local ")).toBe("ana.perez@rat.local");
  });
});
