import { describe, expect, it } from "vitest";
import { inicioDiaSantiago, finDiaSantiago } from "../../lib/fecha";
import {
  FILTROS_BANDEJA_VACIOS,
  aCuerpoBusqueda,
  aFiltrosBandeja,
  aParametrosBusqueda,
  construirWhereArco,
  soloAsignadasA,
  ordenPrisma,
  parsearFiltrosArco,
  serializarBusqueda,
} from "./busqueda";

// Pruebas puras de HU-09 (criterios 3 a 5) y HU-35: parseo de filtros, búsqueda y ordenamiento. Sin base de datos.
const AHORA = new Date("2026-11-23T15:00:00Z");
const UMBRALES = [7, 3, 1];

const sp = (valores: Record<string, string>) => new URLSearchParams(valores);

describe("parsearFiltrosArco", () => {
  it("sin parámetros: sin filtros, orden por plazo, página 1 y tamaño 20", () => {
    const r = parsearFiltrosArco(new URLSearchParams());
    expect(r.errores).toEqual({});
    expect(r.valor).toEqual({ orden: "plazo_asc", page: 1, pageSize: 20 });
  });

  it("lee todos los filtros válidos, con la palabra clave sin espacios sobrantes", () => {
    const r = parsearFiltrosArco(
      sp({
        q: "  Ana Pérez  ",
        estado: "EN_PROCESO",
        tipo: "Acceso",
        plazo: "vencida",
        desde: "2026-11-01",
        hasta: "2026-11-23",
        orden: "estado_desc",
        page: "2",
        pageSize: "50",
      }),
    );
    expect(r.errores).toEqual({});
    expect(r.valor.q).toBe("Ana Pérez");
    expect(r.valor.estado).toBe("EN_PROCESO");
    expect(r.valor.tipo).toBe("Acceso");
    expect(r.valor.plazo).toBe("vencida");
    expect(r.valor.desde?.getTime()).toBe(inicioDiaSantiago("2026-11-01")!.getTime());
    expect(r.valor.hasta?.getTime()).toBe(finDiaSantiago("2026-11-23")!.getTime());
    expect(r.valor.orden).toBe("estado_desc");
    expect(r.valor.page).toBe(2);
    expect(r.valor.pageSize).toBe(50);
  });

  it("una palabra clave solo con espacios no es un filtro", () => {
    const r = parsearFiltrosArco(sp({ q: "   " }));
    expect(r.errores).toEqual({});
    expect(r.valor.q).toBeUndefined();
  });

  it("rechaza valores fuera de lista en estado, tipo, plazo y orden", () => {
    const r = parsearFiltrosArco(sp({ estado: "ARCHIVADA", tipo: "Otro", plazo: "ayer", orden: "nombre" }));
    expect(r.errores).toEqual({ estado: "Valor no válido", tipo: "Valor no válido", plazo: "Valor no válido", orden: "Valor no válido" });
    expect(r.valor.estado).toBeUndefined();
    expect(r.valor.orden).toBe("plazo_asc");
  });

  it("acepta los dos filtros de plazo de HU-14 y rechaza otros", () => {
    expect(parsearFiltrosArco(sp({ plazo: "por_vencer" })).valor.plazo).toBe("por_vencer");
    expect(parsearFiltrosArco(sp({ plazo: "vencida" })).valor.plazo).toBe("vencida");
    expect(parsearFiltrosArco(sp({ plazo: "por_vencer " })).errores.plazo).toBeUndefined(); // se recorta
  });

  it("una fecha que no existe en el calendario es error (2026-02-31)", () => {
    expect(parsearFiltrosArco(sp({ desde: "2026-02-31" })).errores.desde).toBe("Fecha no válida");
    expect(parsearFiltrosArco(sp({ hasta: "23/11/2026" })).errores.hasta).toBe("Fecha no válida");
  });

  it("el rango de fechas debe ir en orden", () => {
    const r = parsearFiltrosArco(sp({ desde: "2026-11-23", hasta: "2026-11-01" }));
    expect(r.errores.hasta).toBe("La fecha final es anterior a la inicial");
  });

  it("la palabra clave tiene máximo 100 caracteres (no se trunca en silencio)", () => {
    const r = parsearFiltrosArco(sp({ q: "a".repeat(101) }));
    expect(r.errores.q).toBe("Máximo 100 caracteres");
    expect(parsearFiltrosArco(sp({ q: "a".repeat(100) })).errores.q).toBeUndefined();
  });

  it("página y tamaño fuera de rango son error por campo", () => {
    const r = parsearFiltrosArco(sp({ page: "0", pageSize: "500" }));
    expect(r.errores.page).toBeDefined();
    expect(r.errores.pageSize).toBeDefined();
  });
});

describe("aParametrosBusqueda (cuerpo JSON → parámetros)", () => {
  it("pasa texto y números, descarta null y vacíos, y marca tipos no válidos", () => {
    const { sp: p, errores } = aParametrosBusqueda({ q: "Ana", page: 2, estado: null, extra: { a: 1 }, flag: true });
    expect(p.get("q")).toBe("Ana");
    expect(p.get("page")).toBe("2");
    expect(p.has("estado")).toBe(false);
    expect(errores).toEqual({ extra: "Valor no válido", flag: "Valor no válido" });
  });

  it("un número no finito es un valor no válido", () => {
    expect(aParametrosBusqueda({ page: Number.NaN }).errores).toEqual({ page: "Valor no válido" });
  });
});

describe("construirWhereArco", () => {
  type Where = { AND?: unknown[]; OR?: unknown[] } & Record<string, unknown>;

  it("sin filtros no restringe nada", () => {
    expect(construirWhereArco({}, AHORA, UMBRALES)).toEqual({});
  });

  it("responsableId limita a las solicitudes asignadas; solo se fija para OPERATIVO", () => {
    expect(construirWhereArco({ responsableId: "U1" }, AHORA, UMBRALES)).toEqual({ AND: [{ responsable_id: "U1" }] });
    expect(soloAsignadasA({ rol: "OPERATIVO", usuarioId: "U1" })).toBe("U1");
    for (const rol of ["DPO", "SUPERADMIN", "AUDITOR"]) expect(soloAsignadasA({ rol, usuarioId: "U1" })).toBeUndefined();
    expect(soloAsignadasA(null)).toBeUndefined();
  });

  it("la palabra clave busca en número de caso, correo y nombre del titular", () => {
    const where = construirWhereArco({ q: "Ana" }, AHORA, UMBRALES) as Where;
    expect(where.AND).toEqual([
      {
        OR: [
          { numero_caso: { contains: "Ana" } },
          { correo_titular: { contains: "Ana" } },
          { titulares: { nombre_completo: { contains: "Ana" } } },
        ],
      },
    ]);
  });

  it("combina estado, tipo y rango de fechas en AND", () => {
    const desde = inicioDiaSantiago("2026-11-01")!;
    const hasta = finDiaSantiago("2026-11-23")!;
    const where = construirWhereArco({ estado: "RECIBIDA", tipo: "Acceso", desde, hasta }, AHORA, UMBRALES) as Where;
    expect(where.AND).toEqual([
      { estado_arco_id: "RECIBIDA" },
      { soli_tipo: "Acceso" },
      { fecha_hora_creacion: { gte: desde, lte: hasta } },
    ]);
  });

  it("'vencida' excluye respondidas y cerradas y exige límite anterior a ahora", () => {
    const where = construirWhereArco({ plazo: "vencida" }, AHORA, UMBRALES) as Where;
    expect(where.AND).toEqual([{ estado_arco_id: { notIn: ["RESPONDIDA", "CERRADA"] }, fecha_hora_limite: { lt: AHORA } }]);
  });

  it("'por vencer' excluye cerradas y exige límite entre ahora y el fin de la ventana", () => {
    const where = construirWhereArco({ plazo: "por_vencer" }, AHORA, UMBRALES) as Where;
    const cond = (where.AND as { fecha_hora_limite: { gte: Date; lte: Date } }[])[0];
    expect(cond.fecha_hora_limite.gte).toEqual(AHORA);
    expect(cond.fecha_hora_limite.lte.getTime()).toBeGreaterThan(AHORA.getTime());
  });
});

describe("ordenPrisma", () => {
  it("fecha: por fecha de recepción, con id como desempate", () => {
    expect(ordenPrisma("fecha_asc")).toEqual([{ fecha_hora_creacion: "asc" }, { solicitud_arco_id: "asc" }]);
    expect(ordenPrisma("fecha_desc")).toEqual([{ fecha_hora_creacion: "desc" }, { solicitud_arco_id: "asc" }]);
  });

  it("estado: por código de estado, con la fecha como desempate", () => {
    expect(ordenPrisma("estado_asc")).toEqual([{ estado_arco_id: "asc" }, { fecha_hora_creacion: "asc" }]);
    expect(ordenPrisma("estado_desc")).toEqual([{ estado_arco_id: "desc" }, { fecha_hora_creacion: "asc" }]);
  });
});

describe("cuerpo de la búsqueda y filtros de la UI", () => {
  it("aCuerpoBusqueda envía solo los campos con valor, con la palabra clave recortada", () => {
    const cuerpo = aCuerpoBusqueda({ ...FILTROS_BANDEJA_VACIOS, q: "  Ana ", page: 3 });
    expect(cuerpo).toEqual({ orden: "plazo_asc", page: 3, q: "Ana" });
  });

  it("aFiltrosBandeja vuelve a fechas YYYY-MM-DD de Santiago (ida y vuelta)", () => {
    const { valor } = parsearFiltrosArco(sp({ desde: "2026-11-01", hasta: "2026-11-23", plazo: "vencida" }));
    const f = aFiltrosBandeja(valor);
    expect(f.desde).toBe("2026-11-01");
    expect(f.hasta).toBe("2026-11-23");
    expect(f.plazo).toBe("vencida");
    expect(f.q).toBe("");
  });

  it("serializarBusqueda convierte fechas a texto ISO sin tocar los conteos", () => {
    const creacion = new Date("2026-11-10T12:00:00Z");
    const limite = new Date("2026-12-10T12:00:00Z");
    const r = serializarBusqueda(
      {
        items: [
          {
            solicitud_arco_id: "ARCO-1",
            numero_caso: "ARCO-2026-000001",
            soli_tipo: "Acceso",
            estado_arco_id: "RECIBIDA",
            fecha_hora_creacion: creacion,
            fecha_hora_limite: limite,
            activo: false,
            responsable: null,
            plazo_vencido: false,
            plazo_por_vencer: false,
          },
        ],
        total: 1,
        page: 1,
        pageSize: 20,
        paginas: 1,
      },
      AHORA,
    );
    expect(r.ahora).toBe(AHORA.toISOString());
    expect(r.items[0].fecha_hora_creacion).toBe(creacion.toISOString());
    expect(r.items[0].fecha_hora_limite).toBe(limite.toISOString());
    expect(r.total).toBe(1);
  });
});
