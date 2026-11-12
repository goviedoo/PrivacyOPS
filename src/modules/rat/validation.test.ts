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

describe("parseFecha", () => {
  it("acepta YYYY-MM-DD y Date; rechaza fechas inexistentes", () => {
    expect(parseFecha("2026-10-01")?.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(parseFecha(new Date("2026-10-01T00:00:00Z"))).not.toBeNull();
    expect(parseFecha("2026-02-30")).toBeNull();
    expect(parseFecha("01/10/2026")).toBeNull();
  });
});
