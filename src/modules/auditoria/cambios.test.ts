import { describe, expect, it } from "vitest";
import { leerCambios, textoValor } from "./cambios";

describe("leerCambios", () => {
  it("JSON de campos: una fila por campo con antes y después, en el orden del valor nuevo", () => {
    const r = leerCambios(
      JSON.stringify({ proceso: "Antiguo", estado_registro: "Validado" }),
      JSON.stringify({ estado_registro: "En revisión (sin validar)", proceso: "Nuevo" }),
      { proceso: "Proceso" },
    );
    expect(r).toEqual({
      tipo: "campos",
      filas: [
        { campo: "estado_registro", etiqueta: "Estado del registro", antes: "Validado", despues: "En revisión (sin validar)" },
        { campo: "proceso", etiqueta: "Proceso", antes: "Antiguo", despues: "Nuevo" },
      ],
      notas: [],
    });
  });

  it("etiquetas: las recibidas ganan a las comunes; una clave desconocida se muestra tal cual", () => {
    const r = leerCambios(null, JSON.stringify({ estado_registro: "Borrador", campo_raro: 1 }), { estado_registro: "Estado" });
    expect(r?.tipo === "campos" && r.filas.map((f) => f.etiqueta)).toEqual(["Estado", "campo_raro"]);
  });

  it("ARCO: estado_arco_id como Estado y el justificativo como nota, no como fila", () => {
    const r = leerCambios(JSON.stringify({ estado_arco_id: "RECIBIDA" }), JSON.stringify({ estado_arco_id: "EN_PROCESO", justificativo: "Falta RUT" }));
    expect(r).toEqual({
      tipo: "campos",
      filas: [{ campo: "estado_arco_id", etiqueta: "Estado", antes: "RECIBIDA", despues: "EN_PROCESO" }],
      notas: [{ campo: "justificativo", etiqueta: "Justificativo", texto: "Falta RUT" }],
    });
  });

  it("solo valor nuevo (CREAR): antes vacío; null, números y booleanos se pasan a texto", () => {
    const r = leerCambios(null, JSON.stringify({ estado_registro: "Borrador", cat_base_licitud_id: null, n: 3, ok: true }));
    expect(r?.tipo === "campos" && r.filas.map((f) => [f.antes, f.despues])).toEqual([["", "Borrador"], ["", ""], ["", "3"], ["", "Sí"]]);
  });

  it("texto libre (otros módulos): se devuelve tal cual, sin intentar emparejar campos", () => {
    expect(leerCambios("RAT vinculados: RAT-001", "RAT vinculados: RAT-001, RAT-002")).toEqual({
      tipo: "texto",
      antes: "RAT vinculados: RAT-001",
      despues: "RAT vinculados: RAT-001, RAT-002",
    });
    expect(leerCambios(null, "AUDITOR")).toEqual({ tipo: "texto", antes: "", despues: "AUDITOR" });
  });

  it("JSON inválido o que no es objeto: se muestra como texto", () => {
    expect(leerCambios('{"proceso": "cortad', null)).toEqual({ tipo: "texto", antes: '{"proceso": "cortad', despues: "" });
    expect(leerCambios("[1,2]", "42")).toEqual({ tipo: "texto", antes: "[1,2]", despues: "42" });
  });

  it("null, vacío u objeto sin claves: nada que mostrar", () => {
    expect(leerCambios(null, null)).toBeNull();
    expect(leerCambios(undefined, "  ")).toBeNull();
    expect(leerCambios("{}", "{}")).toBeNull();
  });

  it("textoValor: objetos y listas como JSON", () => {
    expect(textoValor([1, "a"])).toBe('[1,"a"]');
    expect(textoValor(false)).toBe("No");
    expect(textoValor(undefined)).toBe("");
  });

  it("claves del prototipo (constructor, toString) no traen funciones: valor y etiqueta salen como texto plano", () => {
    const r = leerCambios(null, JSON.stringify({ constructor: "x", toString: null }));
    expect(r).toEqual({
      tipo: "campos",
      filas: [
        { campo: "constructor", etiqueta: "constructor", antes: "", despues: "x" },
        { campo: "toString", etiqueta: "toString", antes: "", despues: "" },
      ],
      notas: [],
    });
    // Tampoco desde los mapas de nombres: "constructor" no es un nombre de catálogo.
    const n = leerCambios(null, JSON.stringify({ area_propietaria_id: "constructor" }), {}, { area_propietaria_id: { A1: "Comercial" } });
    expect(n?.tipo === "campos" && n.filas[0].despues).toBe("constructor");
  });

  it("nombres de catálogo: el ID se muestra con su nombre; un ID desconocido, tal cual", () => {
    const nombres = { area_propietaria_id: { A1: "Comercial" }, cat_base_licitud_id: { CONSENTIMIENTO: "Consentimiento del titular" } };
    const r = leerCambios(
      JSON.stringify({ area_propietaria_id: "A1", cat_base_licitud_id: "CONSENTIMIENTO" }),
      JSON.stringify({ area_propietaria_id: "A9", cat_base_licitud_id: null }),
      {},
      nombres,
    );
    expect(r?.tipo === "campos" && r.filas.map((f) => [f.antes, f.despues])).toEqual([["Comercial", "A9"], ["Consentimiento del titular", ""]]);
  });
});
