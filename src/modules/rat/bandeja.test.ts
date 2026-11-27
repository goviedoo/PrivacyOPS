import { describe, expect, it } from "vitest";
import { filtrarRat, nivelRiesgoDe, ordenarRat, paginarRat, type FilaRat } from "./bandeja";
import { FILTROS_RAT_DEFECTO, leerFiltrosRat, queryRat, type FiltrosRat } from "./filtros";
import type { AvisoVencimiento, EstadoVencimiento } from "./vencimiento";

const aviso = (estado: EstadoVencimiento): AvisoVencimiento => ({ estado, dias: null, umbral: null, urgente: false });

const fila = (o: Partial<FilaRat> & Pick<FilaRat, "tratamiento_id">): FilaRat => ({
  actividad_tratamiento: "Gestión de nómina",
  area_propietaria_id: "AREA-RRHH",
  area: "Recursos Humanos",
  finalidad: "Gestión de personal",
  estado_registro: "Validado",
  nivel_riesgo: "Bajo",
  completitud: 80,
  fecha_ultima_revision: new Date("2026-01-10T00:00:00Z"),
  created_at: new Date("2026-01-01T00:00:00Z"),
  fecha_vencimiento: new Date("2027-01-10T00:00:00Z"),
  aviso_vencimiento: { estado: "VIGENTE", dias: 100, umbral: null, urgente: false },
  ...o,
});

const filas: FilaRat[] = [
  fila({ tratamiento_id: "RAT-003", actividad_tratamiento: "Videovigilancia", area_propietaria_id: "AREA-SEG", area: "Área de Seguridad", finalidad: "Seguridad física", estado_registro: "Borrador", nivel_riesgo: "Alto", aviso_vencimiento: aviso("VENCIDO"), fecha_vencimiento: new Date("2026-05-01T00:00:00Z"), created_at: new Date("2026-03-01T00:00:00Z") }),
  fila({ tratamiento_id: "RAT-001", aviso_vencimiento: aviso("POR_VENCER"), fecha_vencimiento: new Date("2026-12-10T00:00:00Z"), nivel_riesgo: "Medio", created_at: new Date("2026-01-01T00:00:00Z") }),
  fila({ tratamiento_id: "RAT-002", actividad_tratamiento: "Marketing directo", area_propietaria_id: "AREA-COM", area: "Comercial", finalidad: "Promoción", estado_registro: "En revisión (sin validar)", nivel_riesgo: "Sin evaluar", aviso_vencimiento: aviso("SIN_FECHA"), fecha_vencimiento: null, fecha_ultima_revision: null, created_at: new Date("2026-02-01T00:00:00Z") }),
  fila({ tratamiento_id: "RAT-004", actividad_tratamiento: "Cobranza", area_propietaria_id: "AREA-COM", area: "Comercial", estado_registro: "Validado", nivel_riesgo: "Sin evaluar", aviso_vencimiento: aviso("VIGENTE"), fecha_vencimiento: new Date("2027-06-01T00:00:00Z"), created_at: new Date("2026-04-01T00:00:00Z") }),
];

const base: FiltrosRat = { orden: "creado", dir: "asc" };
const ids = (xs: FilaRat[]) => xs.map((r) => r.tratamiento_id);

describe("filtrarRat (HU-19 criterios 2 y 3)", () => {
  it("sin filtros devuelve todo", () => {
    expect(filtrarRat(filas, base)).toHaveLength(4);
  });

  it("búsqueda por ID, actividad, finalidad o área", () => {
    expect(ids(filtrarRat(filas, { ...base, q: "RAT-002" }))).toEqual(["RAT-002"]);
    expect(ids(filtrarRat(filas, { ...base, q: "videovig" }))).toEqual(["RAT-003"]);
    expect(ids(filtrarRat(filas, { ...base, q: "promoción" }))).toEqual(["RAT-002"]);
    expect(ids(filtrarRat(filas, { ...base, q: "comercial" }))).toEqual(["RAT-002", "RAT-004"]);
  });

  it("la búsqueda ignora mayúsculas y tildes", () => {
    expect(ids(filtrarRat(filas, { ...base, q: "AREA DE SEGURIDAD" }))).toEqual(["RAT-003"]);
    expect(ids(filtrarRat(filas, { ...base, q: "seguridad" }))).toEqual(["RAT-003"]);
  });

  it("una búsqueda sin coincidencias devuelve lista vacía", () => {
    expect(filtrarRat(filas, { ...base, q: "no existe" })).toEqual([]);
  });

  it("filtra por estado, área, riesgo y vencimiento", () => {
    expect(ids(filtrarRat(filas, { ...base, estado: "Validado" }))).toEqual(["RAT-001", "RAT-004"]);
    expect(ids(filtrarRat(filas, { ...base, area: "AREA-COM" }))).toEqual(["RAT-002", "RAT-004"]);
    expect(ids(filtrarRat(filas, { ...base, riesgo: "Alto" }))).toEqual(["RAT-003"]);
    expect(ids(filtrarRat(filas, { ...base, riesgo: "Sin evaluar" }))).toEqual(["RAT-002", "RAT-004"]);
    expect(ids(filtrarRat(filas, { ...base, vencimiento: "por_vencer" }))).toEqual(["RAT-001"]);
    expect(ids(filtrarRat(filas, { ...base, vencimiento: "vencido" }))).toEqual(["RAT-003"]);
  });

  it("los filtros se combinan con AND", () => {
    expect(ids(filtrarRat(filas, { ...base, estado: "Validado", area: "AREA-COM" }))).toEqual(["RAT-004"]);
    expect(filtrarRat(filas, { ...base, estado: "Borrador", vencimiento: "por_vencer" })).toEqual([]);
  });
});

describe("ordenarRat", () => {
  it("por ID ascendente y descendente", () => {
    expect(ids(ordenarRat(filas, "id", "asc"))).toEqual(["RAT-001", "RAT-002", "RAT-003", "RAT-004"]);
    expect(ids(ordenarRat(filas, "id", "desc"))).toEqual(["RAT-004", "RAT-003", "RAT-002", "RAT-001"]);
  });

  it("por vencimiento: el más próximo primero y las filas sin fecha al final en ambos sentidos", () => {
    expect(ids(ordenarRat(filas, "vencimiento", "asc"))).toEqual(["RAT-003", "RAT-001", "RAT-004", "RAT-002"]);
    expect(ids(ordenarRat(filas, "vencimiento", "desc"))).toEqual(["RAT-004", "RAT-001", "RAT-003", "RAT-002"]);
  });

  it("por revisión: sin fecha de revisión al final", () => {
    expect(ids(ordenarRat(filas, "revision", "asc")).at(-1)).toBe("RAT-002");
  });

  it("por defecto (creado) respeta la fecha de creación", () => {
    expect(ids(ordenarRat(filas, "creado", "asc"))).toEqual(["RAT-001", "RAT-002", "RAT-003", "RAT-004"]);
  });

  it("no modifica la lista original", () => {
    const copia = ids(filas);
    ordenarRat(filas, "actividad", "desc");
    expect(ids(filas)).toEqual(copia);
  });
});

describe("paginarRat", () => {
  const items = Array.from({ length: 45 }, (_, i) => i + 1);

  it("primera página con rango y navegación", () => {
    const p = paginarRat(items, 1, 20);
    expect(p.items).toHaveLength(20);
    expect([p.desde, p.hasta, p.paginas, p.anterior, p.siguiente, p.total]).toEqual([1, 20, 3, null, 2, 45]);
  });

  it("última página parcial", () => {
    const p = paginarRat(items, 3, 20);
    expect(p.items).toEqual([41, 42, 43, 44, 45]);
    expect([p.desde, p.hasta, p.anterior, p.siguiente]).toEqual([41, 45, 2, null]);
  });

  it("página fuera de rango muestra la última", () => {
    const p = paginarRat(items, 99, 20);
    expect(p.page).toBe(3);
    expect(p.items).toHaveLength(5);
  });

  it("sin resultados: página 1 vacía con rango cero", () => {
    const p = paginarRat([], 1, 20);
    expect([p.items, p.total, p.paginas, p.desde, p.hasta]).toEqual([[], 0, 1, 0, 0]);
  });
});

describe("nivelRiesgoDe", () => {
  it("usa el nivel asignado cuando es de la lista y sin evaluar en otro caso", () => {
    expect(nivelRiesgoDe("Alto")).toBe("Alto");
    expect(nivelRiesgoDe("Crítico")).toBe("Crítico");
    expect(nivelRiesgoDe("Extremo")).toBe("Sin evaluar");
    expect(nivelRiesgoDe(undefined)).toBe("Sin evaluar");
  });
});

describe("leerFiltrosRat (filtros desde la URL)", () => {
  it("lee todos los filtros válidos", () => {
    const f = leerFiltrosRat(new URLSearchParams("q=  nómina &estado=Validado&area=AREA-RRHH&riesgo=Alto&vencimiento=por_vencer&orden=vencimiento&dir=desc"));
    expect(f).toEqual({
      q: "nómina", estado: "Validado", area: "AREA-RRHH", riesgo: "Alto", vencimiento: "por_vencer", orden: "vencimiento", dir: "desc",
    });
  });

  it("sin parámetros: defecto", () => {
    expect(leerFiltrosRat(new URLSearchParams(""))).toEqual(FILTROS_RAT_DEFECTO);
  });

  it("valores desconocidos se ignoran y vuelven al defecto", () => {
    const f = leerFiltrosRat(new URLSearchParams("estado=Inventado&riesgo=Extremo&vencimiento=Vencido&orden=cualquiera&dir=arriba"));
    expect(f).toEqual({ q: undefined, estado: undefined, area: undefined, riesgo: undefined, vencimiento: undefined, orden: "creado", dir: "asc" });
  });

  it("la búsqueda demasiado larga se descarta en vez de truncarse", () => {
    expect(leerFiltrosRat(new URLSearchParams(`q=${"a".repeat(101)}`)).q).toBeUndefined();
  });
});

describe("queryRat (enlaces de la UI)", () => {
  it("sin filtros no agrega nada", () => {
    expect(queryRat(FILTROS_RAT_DEFECTO)).toBe("");
  });

  it("conserva los filtros y agrega la página, sin repetir el defecto", () => {
    const f: FiltrosRat = { q: "RAT-001", vencimiento: "vencido", orden: "id", dir: "asc" };
    expect(queryRat(f, { page: 2, pageSize: undefined })).toBe("?q=RAT-001&vencimiento=vencido&orden=id&page=2");
  });

  it("lo que lee de la URL vuelve a escribirse igual", () => {
    const url = "?estado=Validado&vencimiento=por_vencer&orden=revision&dir=desc";
    const f = leerFiltrosRat(new URLSearchParams(url));
    expect(queryRat(f)).toBe(url);
  });
});
