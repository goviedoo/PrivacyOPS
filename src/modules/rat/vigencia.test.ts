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

  it("respeta el número de meses recibido (parámetro de Regla)", () => {
    expect(estadoRevision("2026-06-01", hoy, 6)).toBe("VIGENTE");
    expect(estadoRevision("2026-04-01", hoy, 6)).toBe("VENCIDA");
  });
});

describe("completitud", () => {
  it("cuenta campos clave llenados sobre el total de campos de APROBADO", () => {
    // 16 campos clave en total: 9 de creación + 4 de revisión + 3 de aprobación
    const llenos = { proceso: "x", actividad: "x", descripcion: "x", areaPropietaria: "x", finalidadId: 1, categoriaTitularId: 1, categoriaDatoMaxId: 1, origenDatos: "TITULAR" };
    expect(completitud({})).toBe(0);
    expect(completitud(llenos)).toBe(50);
    expect(completitud({ ...llenos, proceso: "  " })).toBe(44);
  });
});
