import { describe, expect, it } from "vitest";
import { PLAZO_RESPUESTA_DIAS } from "./dominios";
import { calcularFechaLimite, plazoVencido, plazoVencidoSolicitud } from "./plazo";
import { digitoVerificador, normalizarRut, rutValido } from "./rut";
import { validarSolicitud } from "./validacion";

describe("RUT", () => {
  it("normaliza puntos, espacios y guion al formato canónico", () => {
    expect(normalizarRut("12.345.678-5")).toBe("12345678-5");
    expect(normalizarRut(" 12345678 5 ")).toBe("12345678-5");
    expect(normalizarRut("12345678k")).toBe("12345678-K");
  });

  it("rechaza formas que no son RUT", () => {
    expect(normalizarRut("1234-5")).toBeNull();
    expect(normalizarRut("abc")).toBeNull();
    expect(normalizarRut(12345678)).toBeNull();
  });

  it("calcula el dígito verificador (módulo 11, K = 10, 0 = 11)", () => {
    expect(digitoVerificador("12345678")).toBe("5");
    expect(digitoVerificador("11111111")).toBe("1");
    expect(digitoVerificador("30686957")).toBe("4");
    expect(digitoVerificador("6")).toBe("K");
  });

  it("valida el dígito verificador", () => {
    expect(rutValido("12.345.678-5")).toBe(true);
    expect(rutValido("12.345.678-4")).toBe(false);
    expect(rutValido("")).toBe(false);
  });
});

describe("plazo de respuesta", () => {
  it("el plazo máximo es de 30 días", () => {
    expect(PLAZO_RESPUESTA_DIAS).toBe(30);
  });

  it("fecha límite = creación + 30 días corridos", () => {
    const creacion = new Date("2026-11-19T10:00:00Z");
    expect(calcularFechaLimite(creacion).toISOString()).toBe("2026-12-19T10:00:00.000Z");
  });

  it("vencida sólo después de la fecha límite", () => {
    const limite = new Date("2026-12-19T10:00:00Z");
    expect(plazoVencido(limite, new Date("2026-12-19T09:59:59Z"))).toBe(false);
    expect(plazoVencido(limite, new Date("2026-12-19T10:00:01Z"))).toBe(true);
    expect(plazoVencido(null, new Date())).toBe(false);
  });

  it("plazoVencidoSolicitud: una solicitud CERRADA nunca cuenta como vencida", () => {
    const limite = new Date("2026-12-19T10:00:00Z");
    const despues = new Date("2026-12-25T10:00:00Z");
    expect(plazoVencidoSolicitud({ estado_arco_id: "CERRADA", fecha_hora_limite: limite }, despues)).toBe(false);
  });

  it("plazoVencidoSolicitud: una solicitud RESPONDIDA tampoco cuenta como vencida (ya se respondió)", () => {
    const limite = new Date("2026-12-19T10:00:00Z");
    const despues = new Date("2026-12-25T10:00:00Z");
    expect(plazoVencidoSolicitud({ estado_arco_id: "RESPONDIDA", fecha_hora_limite: limite }, despues)).toBe(false);
  });

  it("plazoVencidoSolicitud: abiertas (incluida RECHAZADA) se rigen por la fecha límite", () => {
    const limite = new Date("2026-12-19T10:00:00Z");
    const antes = new Date("2026-12-18T10:00:00Z");
    const despues = new Date("2026-12-20T10:00:00Z");
    for (const estado_arco_id of ["RECIBIDA", "EN_PROCESO", "RECHAZADA"]) {
      expect(plazoVencidoSolicitud({ estado_arco_id, fecha_hora_limite: limite }, antes)).toBe(false);
      expect(plazoVencidoSolicitud({ estado_arco_id, fecha_hora_limite: limite }, despues)).toBe(true);
    }
    expect(plazoVencidoSolicitud({ estado_arco_id: "RECIBIDA", fecha_hora_limite: null }, despues)).toBe(false);
  });
});

const valida = (): Record<string, unknown> => ({
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez Soto",
  correo_titular: "ana@ejemplo.cl",
  soli_tipo: "Acceso",
  descripcion: "Quiero saber qué datos tienen de mí.",
  politica_aceptada: true,
});

describe("validación de la solicitud (HU-02)", () => {
  it("una solicitud completa no tiene errores", () => {
    expect(validarSolicitud(valida())).toEqual({});
  });

  it("marca cada campo inválido", () => {
    const e = validarSolicitud({
      ...valida(),
      rut: "12.345.678-4",
      nombre_completo: "Ana",
      correo_titular: "no-es-correo",
      soli_tipo: "Otro",
      descripcion: "   ",
      politica_aceptada: false,
    });
    expect(Object.keys(e).sort()).toEqual(
      ["correo_titular", "descripcion", "nombre_completo", "politica_aceptada", "rut", "soli_tipo"],
    );
  });

  it("descripción: máximo 5000 caracteres", () => {
    expect(validarSolicitud({ ...valida(), descripcion: "a".repeat(5000) })).toEqual({});
    expect(validarSolicitud({ ...valida(), descripcion: "a".repeat(5001) }).descripcion).toBe("Máximo 5000 caracteres");
  });

  it("exige la aceptación de la política como true explícito", () => {
    expect(validarSolicitud({ ...valida(), politica_aceptada: "sí" }).politica_aceptada).toBeDefined();
  });
});
