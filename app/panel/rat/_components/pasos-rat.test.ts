import { describe, expect, it } from "vitest";
import type { ContextoCondicional } from "@/modules/rat/condicionales";
import { ENUMS_RAT } from "@/modules/rat/catalogos";
import { ESTADO, type EstadoRegistro } from "@/modules/rat/dominios";
import { completitudPaso as completitudConReglas, marca, pasos, reglasCondicionales, type CampoDef } from "./pasos-rat";

// Pasos sin catálogos de la BD: la completitud solo mira nombres de campos y valores.
const lista = pasos({ finalidades: [], categoriasTitular: [], categoriasDato: [], enums: ENUMS_RAT });
const completitudPaso = (campos: CampoDef[], valores: Record<string, string>, ctx: ContextoCondicional, destino?: EstadoRegistro) =>
  completitudConReglas(campos, valores, reglasCondicionales(valores, ctx), destino);
const paso = (titulo: string) => lista.find((p) => p.titulo === titulo)!.campos;
const NORMAL = { categoriaSensible: false };
const SENSIBLE = { categoriaSensible: true };

describe("completitudPaso", () => {
  it("Actividad vacía: cinco obligatorios y dos opcionales, ninguno completo", () => {
    expect(completitudPaso(paso("Actividad"), {}, NORMAL)).toEqual({ requeridos: 5, requeridosCompletos: 0, opcionales: 2, opcionalesCompletos: 0, completo: false, pct: 0, pendientes: 0 });
  });

  it("cuenta lo lleno (sin espacios) y marca completo al llenar los obligatorios", () => {
    const valores = { proceso: "Ventas", actividad_tratamiento: "Envío", descripcion: "  ", area_propietaria: "Comercial", responsable_interno: "Jefe", subproceso: "Cobranza" };
    expect(completitudPaso(paso("Actividad"), valores, NORMAL)).toMatchObject({ requeridosCompletos: 4, opcionalesCompletos: 1, completo: false });
    expect(completitudPaso(paso("Actividad"), { ...valores, descripcion: "Qué se hace" }, NORMAL).completo).toBe(true);
  });

  it("lo que exige un estado posterior es opcional en Borrador y obligatorio al editar uno en revisión", () => {
    // Borrador: fundamento_licitud (revisión) y evidencia_licitud (aprobación) aún no se exigen.
    expect(completitudPaso(paso("Finalidad y licitud"), {}, NORMAL)).toMatchObject({ requeridos: 4, opcionales: 3 });
    // Editar un RAT en revisión o validado valida contra En revisión (estadoAlEditar): fundamento_licitud pasa a obligatorio.
    expect(completitudPaso(paso("Finalidad y licitud"), {}, NORMAL, ESTADO.EN_REVISION)).toMatchObject({ requeridos: 5, opcionales: 2 });
    expect(completitudPaso(paso("Finalidad y licitud"), {}, NORMAL, ESTADO.VALIDADO)).toMatchObject({ requeridos: 6, opcionales: 1 });
    expect(marca("fundamento_licitud")).toBe("para enviar a revisión");
    expect(marca("fundamento_licitud", ESTADO.EN_REVISION)).toBe("obligatorio");
    expect(marca("evidencia_licitud", ESTADO.EN_REVISION)).toBe("para aprobar");
  });

  it("cuenta las selecciones respondidas como pendientes", () => {
    const r = completitudPaso(paso("Terceros y conservación"), { intervienen_terceros: "Pendiente de informar", transferencia_internacional: "No", plazo_conservacion: "5 años", fundamento_plazo_eliminacion: "Ley" }, NORMAL);
    expect(r).toMatchObject({ completo: true, pendientes: 1 });
    expect(completitudPaso(paso("Actividad"), { proceso: "Pendiente de informar" }, NORMAL).pendientes).toBe(0); // texto libre, no selección
  });

  it("con transferencia Sí, países y mecanismo pasan a obligatorios; NO APLICA no lo completa", () => {
    const base = { intervienen_terceros: "No", transferencia_internacional: "Sí", plazo_conservacion: "5 años", fundamento_plazo_eliminacion: "Ley" };
    expect(completitudPaso(paso("Terceros y conservación"), base, NORMAL)).toMatchObject({ requeridos: 6, requeridosCompletos: 4, opcionales: 0 });
    const conMecanismo = { ...base, paises_destino: "EE.UU.", mecanismo_transferencia: "NO_APLICA" };
    expect(completitudPaso(paso("Terceros y conservación"), conMecanismo, NORMAL)).toMatchObject({ requeridosCompletos: 5, completo: false });
    expect(completitudPaso(paso("Terceros y conservación"), { ...conMecanismo, mecanismo_transferencia: "CLAUSULAS" }, NORMAL).completo).toBe(true);
  });

  it("los campos ocultos por un No no cuentan", () => {
    const r = completitudPaso(paso("Terceros y conservación"), { intervienen_terceros: "No", transferencia_internacional: "No" }, NORMAL);
    // Quedan visibles: los dos Sí/No, plazo y fundamento (encargados, países y mecanismo se ocultan).
    expect(r).toMatchObject({ requeridos: 4, requeridosCompletos: 2, opcionales: 0 });
  });

  it("la EIPD pasa a obligatoria con dato sensible", () => {
    expect(completitudPaso(paso("Seguridad, información y control"), {}, NORMAL).requeridos).toBe(4);
    expect(completitudPaso(paso("Seguridad, información y control"), {}, SENSIBLE).requeridos).toBe(5);
  });
});
