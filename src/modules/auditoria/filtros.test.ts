import { describe, expect, it } from "vitest";
import { leerFiltrosAuditoria, queryAuditoria } from "./filtros";

describe("leerFiltrosAuditoria (HU-34 criterio 5, HU-35 criterio 5)", () => {
  it("acepta un ID de usuario interno", () => {
    expect(leerFiltrosAuditoria(new URLSearchParams("usuario_id=USR-a1b2c3d4e5f6")).usuario_id).toBe("USR-a1b2c3d4e5f6");
  });

  it("nunca acepta un correo como filtro de usuario (datos personales fuera de la URL)", () => {
    const f = leerFiltrosAuditoria(new URLSearchParams("usuario_id=ana.perez@correo.cl"));
    expect(f.usuario_id).toBeUndefined();
    expect(queryAuditoria(f)).toBe("");
  });

  it("rechaza identificadores con espacios, puntos o más de 30 caracteres", () => {
    expect(leerFiltrosAuditoria(new URLSearchParams("usuario_id=ana perez")).usuario_id).toBeUndefined();
    expect(leerFiltrosAuditoria(new URLSearchParams("usuario_id=ana.perez")).usuario_id).toBeUndefined();
    expect(leerFiltrosAuditoria(new URLSearchParams(`usuario_id=${"a".repeat(31)}`)).usuario_id).toBeUndefined();
  });

  it("el módulo solo acepta valores de la matriz", () => {
    expect(leerFiltrosAuditoria(new URLSearchParams("modulo=rat")).modulo).toBe("rat");
    expect(leerFiltrosAuditoria(new URLSearchParams("modulo=cuentas")).modulo).toBe("cuentas");
    expect(leerFiltrosAuditoria(new URLSearchParams("modulo=inventado")).modulo).toBeUndefined();
  });

  it("la acción es texto libre de hasta 60 caracteres; más largo se descarta", () => {
    expect(leerFiltrosAuditoria(new URLSearchParams("accion=CREAR")).accion).toBe("CREAR");
    expect(leerFiltrosAuditoria(new URLSearchParams(`accion=${"A".repeat(61)}`)).accion).toBeUndefined();
  });

  it("fechas: día válido se convierte en rango; fecha inexistente se descarta", () => {
    const ok = leerFiltrosAuditoria(new URLSearchParams("desde=2026-03-02&hasta=2026-03-03"));
    expect(ok.desde).toBeInstanceOf(Date);
    expect(ok.hasta).toBeInstanceOf(Date);
    expect([ok.desdeTexto, ok.hastaTexto]).toEqual(["2026-03-02", "2026-03-03"]);

    const malo = leerFiltrosAuditoria(new URLSearchParams("desde=2026-02-31&hasta=hoy"));
    expect([malo.desde, malo.hasta, malo.desdeTexto, malo.hastaTexto]).toEqual([undefined, undefined, "", ""]);
  });

  it("orden: asc explícito; cualquier otro valor es el más reciente primero", () => {
    expect(leerFiltrosAuditoria(new URLSearchParams("orden=asc")).orden).toBe("asc");
    expect(leerFiltrosAuditoria(new URLSearchParams("orden=xyz")).orden).toBe("desc");
    expect(leerFiltrosAuditoria(new URLSearchParams("")).orden).toBe("desc");
  });
});

describe("queryAuditoria (enlaces de la UI)", () => {
  it("sin filtros no agrega nada", () => {
    expect(queryAuditoria(leerFiltrosAuditoria(new URLSearchParams("")))).toBe("");
  });

  it("conserva los filtros y agrega la página", () => {
    const f = leerFiltrosAuditoria(new URLSearchParams("usuario_id=USR-1&modulo=rat"));
    expect(queryAuditoria(f, { page: 2 })).toBe("?usuario_id=USR-1&modulo=rat&page=2");
  });

  it("lo que se lee de la URL vuelve a escribirse igual (orden canónico)", () => {
    const url = "?modulo=rat&desde=2026-03-02&orden=asc";
    expect(queryAuditoria(leerFiltrosAuditoria(new URLSearchParams(url)))).toBe(url);
  });
});
