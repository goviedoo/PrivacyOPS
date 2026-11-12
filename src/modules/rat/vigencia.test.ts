import { describe, expect, it } from "vitest";
import { completitud, estadoRevision } from "./vigencia";

const hoy = new Date("2026-11-08T15:30:00Z");

describe("estadoRevision", () => {
  it("SIN_FECHA cuando no hay fecha de última revisión", () => {
    expect(estadoRevision(null, hoy, 12)).toBe("SIN_FECHA");
  });

  it("VIGENTE hasta el mismo día del vencimiento, VENCIDA después", () => {
    expect(estadoRevision("2026-01-01", hoy, 12)).toBe("VIGENTE");
    expect(estadoRevision("2025-11-08", hoy, 12)).toBe("VIGENTE");
    expect(estadoRevision("2025-11-07", hoy, 12)).toBe("VENCIDA");
  });

  it("respeta el número de meses recibido", () => {
    expect(estadoRevision("2026-06-01", hoy, 6)).toBe("VIGENTE");
    expect(estadoRevision("2026-04-01", hoy, 6)).toBe("VENCIDA");
  });
});

describe("completitud", () => {
  it("cuenta campos clave llenados sobre el total de campos de Validado", () => {
    // 21 de creación + 1 de revisión + 3 de validación = 25 campos clave
    const llenos = {
      proceso: "x", actividad_tratamiento: "x", descripcion: "x", area_propietaria: "x", responsable_interno: "x",
      cat_finalidad_id: "F01", finalidad_especifica: "x", cat_categoria_titular_id: "T01", categoria_dato_max_id: "D01",
      origen_datos: "Titular directamente", mecanismo_obtencion: "x", operaciones: "x", sistemas: "x",
      intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "x",
      fundamento_plazo_eliminacion: "x", medidas_seguridad: "x", evidencia_seguridad: "x",
      medio_informacion: "Otro", canal_derechos: "x",
    };
    expect(completitud({})).toBe(0);
    expect(completitud(llenos)).toBe(84); // 21 de 25
    expect(completitud({ ...llenos, proceso: "  " })).toBe(80);
  });
});
