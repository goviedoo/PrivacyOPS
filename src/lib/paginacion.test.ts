import { describe, expect, it } from "vitest";
import { leerPaginacion, PAGE_MAXIMA, PAGE_SIZE_DEFECTO, PAGE_SIZE_MAXIMO, rangoPagina } from "./paginacion";

describe("rangoPagina", () => {
  it("primera página de varias: desde 1, hasta pageSize, siguiente 2, sin anterior", () => {
    expect(rangoPagina({ total: 25, page: 1, pageSize: 10 })).toEqual({ paginas: 3, desde: 1, hasta: 10, anterior: null, siguiente: 2 });
  });

  it("última página parcial: hasta = total, sin siguiente", () => {
    expect(rangoPagina({ total: 25, page: 3, pageSize: 10 })).toEqual({ paginas: 3, desde: 21, hasta: 25, anterior: 2, siguiente: null });
  });

  it("sin filas: paginas mínimo 1, desde y hasta 0", () => {
    expect(rangoPagina({ total: 0, page: 1, pageSize: 20 })).toEqual({ paginas: 1, desde: 0, hasta: 0, anterior: null, siguiente: null });
  });

  it("página fuera de rango: sin filas en la página, sin siguiente", () => {
    expect(rangoPagina({ total: 5, page: 4, pageSize: 2 })).toEqual({ paginas: 3, desde: 0, hasta: 0, anterior: 3, siguiente: null });
  });

  it("total exacto múltiplo del tamaño: última página completa", () => {
    expect(rangoPagina({ total: 20, page: 2, pageSize: 10 })).toEqual({ paginas: 2, desde: 11, hasta: 20, anterior: 1, siguiente: null });
  });
});

describe("leerPaginacion", () => {
  it("sin parámetros: page 1 y el tamaño por defecto, sin errores", () => {
    expect(leerPaginacion(new URLSearchParams())).toEqual({ page: 1, pageSize: PAGE_SIZE_DEFECTO, errors: {} });
  });

  it("valores válidos se devuelven tal cual", () => {
    expect(leerPaginacion(new URLSearchParams("page=3&pageSize=" + PAGE_SIZE_MAXIMO))).toEqual({
      page: 3,
      pageSize: PAGE_SIZE_MAXIMO,
      errors: {},
    });
  });

  it("defecto: pageSize propio cuando la URL no lo trae", () => {
    expect(leerPaginacion(new URLSearchParams(), { defecto: 10 }).pageSize).toBe(10);
    expect(leerPaginacion(new URLSearchParams("pageSize=30"), { defecto: 10 }).pageSize).toBe(30);
  });

  it("page < 1, no numérica o pageSize fuera de 1..100 dan error por campo", () => {
    expect(leerPaginacion(new URLSearchParams("page=0")).errors).toHaveProperty("page");
    expect(leerPaginacion(new URLSearchParams("page=abc")).errors).toHaveProperty("page");
    expect(leerPaginacion(new URLSearchParams("pageSize=0")).errors).toHaveProperty("pageSize");
    expect(leerPaginacion(new URLSearchParams("pageSize=101")).errors).toHaveProperty("pageSize");
    expect(leerPaginacion(new URLSearchParams("pageSize=1.5")).errors).toHaveProperty("pageSize");
  });

  it("page por encima del tope (o desbordada) responde error de rango, nunca un valor que llegue a la BD", () => {
    expect(leerPaginacion(new URLSearchParams(`page=${PAGE_MAXIMA}`))).toEqual({ page: PAGE_MAXIMA, pageSize: PAGE_SIZE_DEFECTO, errors: {} });
    const sobre = leerPaginacion(new URLSearchParams(`page=${PAGE_MAXIMA + 1}`));
    expect(sobre.errors).toEqual({ page: "Número de página fuera de rango" });
    expect(sobre.page).toBe(1);
    expect(leerPaginacion(new URLSearchParams("page=99999999999999999999")).errors).toEqual({ page: "Número de página fuera de rango" });
    expect(leerPaginacion(new URLSearchParams("page=abc")).errors).toEqual({ page: "Número no válido" });
  });
});
