import { describe, expect, it } from "vitest";
import { parseFecha, validarRat } from "./validation";
import { ESTADO } from "./dominios";

const base = {
  proceso: "Nómina",
  actividad_tratamiento: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH",
  cat_finalidad_id: "F01",
  finalidad_especifica: "Pagar remuneraciones",
  cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente",
  mecanismo_obtencion: "Contrato",
  operaciones: "Registro y cálculo",
  sistemas: "Sistema de nómina",
  intervienen_terceros: "No",
  transferencia_internacional: "No",
  plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal laboral",
  medidas_seguridad: "Acceso por rol",
  evidencia_seguridad: "Política de seguridad v2",
  medio_informacion: "Cláusula contractual",
  canal_derechos: "correo",
};
const revision = { fundamento_licitud: "Art. 13 c" };
const validado = { evidencia_licitud: "contrato firmado", validado_por_cargo: "DPO", fecha_ultima_revision: "2026-10-01" };

describe("validarRat", () => {
  it("Borrador: exige todas las columnas NOT NULL de tratamiento", () => {
    expect(Object.keys(validarRat({}, ESTADO.BORRADOR)).sort()).toEqual(Object.keys(base).sort());
    expect(validarRat({ ...base }, ESTADO.BORRADOR)).toEqual({});
  });

  it("En revisión: agrega el fundamento de la licitud", () => {
    expect(Object.keys(validarRat(base, ESTADO.EN_REVISION))).toEqual(["fundamento_licitud"]);
    expect(validarRat({ ...base, ...revision }, ESTADO.EN_REVISION)).toEqual({});
  });

  it("Validado: agrega evidencia, cargo y fecha de revisión", () => {
    const e = validarRat({ ...base, ...revision }, ESTADO.VALIDADO);
    expect(Object.keys(e).sort()).toEqual(["evidencia_licitud", "fecha_ultima_revision", "validado_por_cargo"]);
    expect(validarRat({ ...base, ...revision, ...validado }, ESTADO.VALIDADO)).toEqual({});
  });

  it("texto sólo con espacios cuenta como vacío", () => {
    expect(validarRat({ ...base, proceso: "   " }, ESTADO.BORRADOR)).toEqual({ proceso: "Obligatorio" });
  });

  it("valida dominios de texto y fecha", () => {
    const e = validarRat({ ...base, origen_datos: "MARCIANO", fecha_ultima_revision: "2026-02-30" }, ESTADO.BORRADOR);
    expect(e).toEqual({ origen_datos: "Valor no válido", fecha_ultima_revision: "Fecha no válida" });
  });

  it("acepta 'Pendiente de informar' en los dominios que lo incluyen", () => {
    expect(validarRat({ ...base, intervienen_terceros: "Pendiente de informar" }, ESTADO.BORRADOR)).toEqual({});
  });
});

describe("validarRat: tipo y longitud (límites de columna)", () => {
  it("acepta exactamente el máximo y rechaza un carácter más", () => {
    expect(validarRat({ ...base, proceso: "a".repeat(120) }, ESTADO.BORRADOR)).toEqual({});
    expect(validarRat({ ...base, proceso: "a".repeat(121) }, ESTADO.BORRADOR)).toEqual({ proceso: "Máximo 120 caracteres" });
    expect(validarRat({ ...base, actividad_tratamiento: "a".repeat(151) }, ESTADO.BORRADOR)).toEqual({ actividad_tratamiento: "Máximo 150 caracteres" });
    expect(validarRat({ ...base, sistemas: "a".repeat(256) }, ESTADO.BORRADOR)).toEqual({ sistemas: "Máximo 255 caracteres" });
    expect(validarRat({ ...base, referencia_aviso: "a".repeat(256) }, ESTADO.BORRADOR)).toEqual({ referencia_aviso: "Máximo 255 caracteres" });
  });

  it("cuenta caracteres (no unidades UTF-16): un emoji cuenta como uno", () => {
    expect(validarRat({ ...base, proceso: "😀".repeat(120) }, ESTADO.BORRADOR)).toEqual({});
    expect(validarRat({ ...base, proceso: "😀".repeat(121) }, ESTADO.BORRADOR)).toEqual({ proceso: "Máximo 120 caracteres" });
  });

  it("el área propietaria admite 120 caracteres (nombre de area_propietaria)", () => {
    expect(validarRat({ ...base, area_propietaria: "a".repeat(121) }, ESTADO.BORRADOR)).toEqual({ area_propietaria: "Máximo 120 caracteres" });
  });

  it("rechaza valores no textuales en campos de texto", () => {
    const e = validarRat({ ...base, proceso: 123, descripcion: ["x"], sistemas: { a: 1 }, operaciones: true }, ESTADO.BORRADOR);
    expect(e).toEqual({
      proceso: "Debe ser texto",
      descripcion: "Debe ser texto",
      sistemas: "Debe ser texto",
      operaciones: "Debe ser texto",
    });
  });

  it("un valor no textual en un campo obligatorio no se da por vacío", () => {
    expect(validarRat({ ...base, responsable_interno: 0 }, ESTADO.BORRADOR)).toEqual({ responsable_interno: "Debe ser texto" });
  });

  it("el dominio de enum prevalece sobre el error de tipo", () => {
    expect(validarRat({ ...base, origen_datos: 5 }, ESTADO.BORRADOR)).toEqual({ origen_datos: "Valor no válido" });
  });
});

describe("validarRat: reglas condicionales (HU-15 c4)", () => {
  it("se aplican desde Borrador, junto con los obligatorios", () => {
    const e = validarRat({ ...base, transferencia_internacional: "Sí", proceso: "" }, ESTADO.BORRADOR);
    expect(e).toEqual({
      proceso: "Obligatorio",
      paises_destino: "Obligatorio: hay transferencia internacional",
      mecanismo_transferencia: "Obligatorio: hay transferencia internacional",
    });
  });

  it("la EIPD por dato sensible depende del contexto que pasa quien llama", () => {
    expect(validarRat(base, ESTADO.BORRADOR, { categoriaSensible: true })).toEqual({
      referencia_eipd: "Obligatorio: se tratan datos sensibles o de categoría especial (art. 15 ter d)",
    });
    expect(validarRat(base, ESTADO.BORRADOR, { categoriaSensible: false })).toEqual({});
  });

  it("un mecanismo fuera de dominio sigue siendo 'Valor no válido'", () => {
    const e = validarRat({ ...base, transferencia_internacional: "Sí", paises_destino: "Perú", mecanismo_transferencia: "OTRO" }, ESTADO.BORRADOR);
    expect(e).toEqual({ mecanismo_transferencia: "Valor no válido" });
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
