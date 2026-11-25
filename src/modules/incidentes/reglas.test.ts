import { describe, expect, it } from "vitest";
import { leerFiltrosIncidentes, queryIncidentes } from "./filtros";
import { nivelPropuesto, validarEvaluacion, validarIncidente } from "./reglas";

const AHORA = new Date("2026-11-25T12:00:00Z");
const incidente = () => ({
  tipo: "Acceso no autorizado",
  origen: "Externo",
  fecha_hora: "2026-11-20T10:00:00Z",
  descripcion: "d",
  sistemas_afectados: "BD clientes",
  alcance: "1.200 titulares",
  punto_contacto: "seguridad@x.cl",
  consecuencias: "c",
  medidas_inmediatas: "m",
});
const VALIDADO = "Validado";
const evaluacion = () => ({
  tipologia_datos: "Identificativos",
  titulares_afectados: 1200,
  sistemas_afectados_n: 1,
  probabilidad: "Medio",
  impacto: "Medio",
  nivel_asignado: "Medio",
  notificar_apdp: false,
  fundamento_notificacion: "Bajo impacto",
});

describe("validarIncidente", () => {
  it("acepta un incidente completo, con o sin RAT", () => {
    expect(validarIncidente(incidente(), AHORA)).toEqual({});
    expect(validarIncidente({ ...incidente(), rats: ["RAT-001"] }, AHORA)).toEqual({});
  });

  it("marca obligatorios, longitudes, fecha futura o inválida y RAT mal formados", () => {
    const e = validarIncidente({ ...incidente(), tipo: " ", origen: "x".repeat(121), fecha_hora: "2026-12-01T00:00:00Z", rats: [1] }, AHORA);
    expect(e).toEqual({ tipo: "Obligatorio", origen: "Máximo 120 caracteres", fecha_hora: "No puede ser posterior a la fecha actual", rats: "Selección no válida" });
    expect(validarIncidente({ ...incidente(), fecha_hora: "ayer" }, AHORA).fecha_hora).toBe("Fecha no válida");
    expect(validarIncidente({}, AHORA).fecha_hora).toBe("Obligatorio");
  });
});

describe("nivelPropuesto (provisional)", () => {
  it("usa la matriz y sube un nivel si un RAT Validado es sensible o a gran escala", () => {
    expect(nivelPropuesto("Medio", "Medio", [])).toBe("Medio");
    expect(nivelPropuesto("Medio", "Medio", [{ estado_registro: VALIDADO, sensible: true, gran_escala: "NO" }])).toBe("Alto");
    expect(nivelPropuesto("Bajo", "Bajo", [{ estado_registro: VALIDADO, sensible: false, gran_escala: "SI" }])).toBe("Medio");
    expect(nivelPropuesto("Crítico", "Crítico", [{ estado_registro: VALIDADO, sensible: true, gran_escala: "SI" }])).toBe("Crítico");
  });

  it("un RAT no Validado no eleva", () => {
    expect(nivelPropuesto("Medio", "Medio", [{ estado_registro: "Borrador", sensible: true, gran_escala: "SI" }])).toBe("Medio");
  });
});

describe("validarEvaluacion", () => {
  it("válida si el nivel asignado coincide con el propuesto", () => {
    expect(validarEvaluacion(evaluacion(), [])).toEqual({ errores: {}, propuesto: "Medio" });
  });

  it("exige justificación si el nivel asignado difiere del propuesto", () => {
    expect(validarEvaluacion({ ...evaluacion(), nivel_asignado: "Bajo" }, []).errores).toHaveProperty("justificacion_ajuste");
    expect(validarEvaluacion({ ...evaluacion(), nivel_asignado: "Bajo", justificacion_ajuste: "mitigado" }, []).errores).toEqual({});
  });

  it("exige fundamento, decisión Sí/No, enteros no negativos y niveles válidos", () => {
    const { errores, propuesto } = validarEvaluacion(
      { ...evaluacion(), fundamento_notificacion: "", notificar_apdp: "si", titulares_afectados: -1, sistemas_afectados_n: 1.5, probabilidad: "Alta" },
      [],
    );
    expect(propuesto).toBeNull();
    expect(Object.keys(errores).sort()).toEqual(["fundamento_notificacion", "notificar_apdp", "probabilidad", "sistemas_afectados_n", "titulares_afectados"]);
  });
});

describe("filtros del listado", () => {
  it("lee filtros válidos y reporta los no válidos", () => {
    const r = leerFiltrosIncidentes(new URLSearchParams("q=BD&estado=CERRADO&severidad=Alto&rat=RAT-001&desde=2026-01-01&page=2"));
    expect(r.filtros).toEqual({ q: "BD", estado: "CERRADO", severidad: "Alto", rat: "RAT-001", desde: "2026-01-01" });
    expect(r.page).toBe(2);
    expect(r.errores).toEqual({});
    const malo = leerFiltrosIncidentes(new URLSearchParams("estado=X&severidad=Alta&hasta=2026-02-31"));
    expect(malo.filtros).toEqual({});
    expect(Object.keys(malo.errores).sort()).toEqual(["estado", "hasta", "severidad"]);
  });

  it("queryIncidentes omite vacíos", () => {
    expect(queryIncidentes({ q: "a", estado: undefined }, { page: 2 })).toBe("?q=a&page=2");
    expect(queryIncidentes({})).toBe("");
  });
});
