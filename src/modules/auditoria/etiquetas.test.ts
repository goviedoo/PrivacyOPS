import { describe, expect, it } from "vitest";
import { describirAccion } from "./etiquetas";

describe("describirAccion", () => {
  it("códigos sin detalle", () => {
    expect(describirAccion("INICIO_SESION")).toEqual({ codigo: "INICIO_SESION", nombre: "Inicio de sesión", detalle: "" });
    expect(describirAccion("LOGIN_FALLIDO").nombre).toBe("Inicio de sesión fallido");
  });

  it("separa el detalle y muestra las transiciones con flecha", () => {
    expect(describirAccion("ESTADO SOL-1 RECIBIDA -> EN_PROCESO: falta un dato")).toEqual({
      codigo: "ESTADO",
      nombre: "Cambio de estado ARCO+",
      detalle: "SOL-1 RECIBIDA → EN_PROCESO: falta un dato",
    });
    expect(describirAccion("IMPORT_RAT RAT-005 (hoja RAT) -> Borrador").detalle).toBe("RAT-005 (hoja RAT) → Borrador");
  });

  it("asignación y quitado de responsable ARCO+", () => {
    expect(describirAccion("ASIGNAR_RESPONSABLE ARCO-1")).toEqual({ codigo: "ASIGNAR_RESPONSABLE", nombre: "Responsable ARCO+ asignado", detalle: "ARCO-1" });
    expect(describirAccion("QUITAR_RESPONSABLE ARCO-1").nombre).toBe("Responsable ARCO+ quitado");
  });

  it("acceso denegado en lenguaje simple", () => {
    expect(describirAccion("ACCESO_DENEGADO consultar")).toEqual({ codigo: "ACCESO_DENEGADO", nombre: "Acceso denegado", detalle: "al consultar" });
  });

  it("un código desconocido se muestra tal cual", () => {
    expect(describirAccion("OTRA_COSA x y")).toEqual({ codigo: "OTRA_COSA", nombre: "OTRA_COSA x y", detalle: "" });
  });
  it("EDITAR con etiquetas muestra los nombres de campo legibles y conserva id y estado", () => {
    const etiquetas = { proceso: "Proceso", area_propietaria_id: "Área propietaria" };
    expect(describirAccion("EDITAR RAT-004: proceso, area_propietaria_id, otro (Validado -> En revisión (sin validar))", etiquetas).detalle)
      .toBe("RAT-004: Proceso, Área propietaria, otro (Validado → En revisión (sin validar))");
    expect(describirAccion("EDITAR RAT-004: proceso").detalle).toBe("RAT-004: proceso");
  });
});
