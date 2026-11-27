import { afterEach, describe, expect, it } from "vitest";
import { condicionPorVencer, condicionVencidas } from "../dashboard/indicadores";
import { construirWhereArco } from "./busqueda";
import { claveDiaSantiago } from "../../lib/fecha";
import { calcularFechaLimite, diasRestantes, finVentanaPorVencer, plazoPorVencer, plazoPorVencerSolicitud, plazoVencidoSolicitud } from "./plazo";

// Pruebas puras de HU-14 (alertas de vencimiento). Santiago está en UTC-3 en noviembre de 2026.
const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date("2026-11-23T15:00:00Z"); // 23-nov 12:00 en Santiago
const UMBRALES = [7, 3, 1];

describe("calcularFechaLimite (plazo configurable, HU-14 criterio 1)", () => {
  const original = process.env.PLAZO_ARCO_DIAS;
  afterEach(() => {
    if (original === undefined) delete process.env.PLAZO_ARCO_DIAS;
    else process.env.PLAZO_ARCO_DIAS = original;
  });

  it("suma 30 días corridos por defecto", () => {
    delete process.env.PLAZO_ARCO_DIAS;
    expect(calcularFechaLimite(AHORA).getTime() - AHORA.getTime()).toBe(30 * DIA);
  });

  it("usa PLAZO_ARCO_DIAS para las solicitudes nuevas", () => {
    process.env.PLAZO_ARCO_DIAS = "45";
    expect(calcularFechaLimite(AHORA).getTime() - AHORA.getTime()).toBe(45 * DIA);
  });

  it("un PLAZO_ARCO_DIAS no válido cae al defecto de 30", () => {
    process.env.PLAZO_ARCO_DIAS = "abc";
    expect(calcularFechaLimite(AHORA).getTime() - AHORA.getTime()).toBe(30 * DIA);
  });

  it("un plazo explícito gana sobre la configuración", () => {
    process.env.PLAZO_ARCO_DIAS = "45";
    expect(calcularFechaLimite(AHORA, 10).getTime() - AHORA.getTime()).toBe(10 * DIA);
  });
});

describe("días restantes por día de calendario de Santiago", () => {
  it("23:00 de un día a las 07:00 del siguiente son 1 día, aunque haya 8 horas", () => {
    const ahora = new Date("2026-11-22T02:00:00Z"); // 21-nov 23:00 en Santiago
    const limite = new Date("2026-11-22T10:00:00Z"); // 22-nov 07:00 en Santiago
    expect(diasRestantes(limite, ahora)).toBe(1);
    expect(claveDiaSantiago(ahora)).toBe("2026-11-21");
  });

  it("el mismo día son 0 días y un límite pasado son negativos", () => {
    expect(diasRestantes(new Date("2026-11-23T20:00:00Z"), AHORA)).toBe(0);
    expect(diasRestantes(new Date("2026-11-20T15:00:00Z"), AHORA)).toBe(-3);
  });
});

describe("plazo por vencer (HU-14 criterio 3)", () => {
  const enDias = (d: number) => new Date(AHORA.getTime() + d * DIA);

  it("dentro de la ventana de aviso (7 días con umbrales 7,3,1) es por vencer", () => {
    expect(plazoPorVencer(enDias(7), AHORA, UMBRALES)).toBe(true);
    expect(plazoPorVencer(enDias(1), AHORA, UMBRALES)).toBe(true);
  });

  it("fuera de la ventana no es por vencer", () => {
    expect(plazoPorVencer(enDias(8), AHORA, UMBRALES)).toBe(false);
  });

  it("una solicitud ya vencida no es por vencer", () => {
    expect(plazoPorVencer(new Date(AHORA.getTime() - 60 * 60 * 1000), AHORA, UMBRALES)).toBe(false);
  });

  it("sin fecha límite no es por vencer", () => {
    expect(plazoPorVencer(null, AHORA, UMBRALES)).toBe(false);
  });

  it("una solicitud CERRADA no entra en la ventana aunque su plazo esté cerca", () => {
    const s = { estado_arco_id: "CERRADA", fecha_hora_limite: enDias(2) };
    expect(plazoPorVencerSolicitud(s, AHORA, UMBRALES)).toBe(false);
    expect(plazoVencidoSolicitud(s, AHORA)).toBe(false);
  });

  it("una solicitud RESPONDIDA no corre plazo: ni por vencer ni vencida", () => {
    expect(plazoPorVencerSolicitud({ estado_arco_id: "RESPONDIDA", fecha_hora_limite: enDias(2) }, AHORA, UMBRALES)).toBe(false);
    expect(plazoVencidoSolicitud({ estado_arco_id: "RESPONDIDA", fecha_hora_limite: enDias(-2) }, AHORA)).toBe(false);
  });

  it("el dashboard excluye respondidas y cerradas de vencidas y por vencer", () => {
    const sinPlazo = { notIn: ["RESPONDIDA", "CERRADA"] };
    expect((condicionVencidas(AHORA) as { estado_arco_id: unknown }).estado_arco_id).toEqual(sinPlazo);
    expect((condicionPorVencer(AHORA, UMBRALES) as { estado_arco_id: unknown }).estado_arco_id).toEqual(sinPlazo);
  });

  it("con umbrales configurados más cortos la ventana se reduce", () => {
    expect(plazoPorVencer(enDias(5), AHORA, [3])).toBe(false);
    expect(plazoPorVencer(enDias(3), AHORA, [3])).toBe(true);
  });
});

describe("ventana SQL equivalente a la regla de la aplicación", () => {
  it("el límite superior es el fin del día de Santiago de max(umbrales) días después", () => {
    // 23-nov + 7 días = 30-nov (Santiago). Fin del día: 1-dic 02:59:59.999 UTC.
    expect(finVentanaPorVencer(AHORA, UMBRALES).toISOString()).toBe("2026-12-01T02:59:59.999Z");
  });

  it("el último instante del día 7 entra y el primer instante del día 8 no", () => {
    const fin = finVentanaPorVencer(AHORA, UMBRALES);
    expect(plazoPorVencer(fin, AHORA, UMBRALES)).toBe(true);
    expect(plazoPorVencer(new Date(fin.getTime() + 1), AHORA, UMBRALES)).toBe(false);
  });

  it("construirWhereArco usa esa misma ventana para el filtro 'por vencer'", () => {
    const where = construirWhereArco({ plazo: "por_vencer" }, AHORA, UMBRALES) as unknown as { AND: Record<string, unknown>[] };
    const cond = where.AND.find((c) => "fecha_hora_limite" in c) as unknown as { fecha_hora_limite: { gte: Date; lte: Date } };
    expect(cond.fecha_hora_limite.gte.getTime()).toBe(AHORA.getTime());
    expect(cond.fecha_hora_limite.lte.getTime()).toBe(finVentanaPorVencer(AHORA, UMBRALES).getTime());
  });

  it("para límites cada 6 horas, la condición SQL y la regla JS dan lo mismo", () => {
    const { lte } = (construirWhereArco({ plazo: "por_vencer" }, AHORA, UMBRALES) as unknown as { AND: { fecha_hora_limite?: { lte: Date } }[] })
      .AND.find((c) => c.fecha_hora_limite)!.fecha_hora_limite!;
    for (let h = -48; h <= 24 * 10; h += 6) {
      const limite = new Date(AHORA.getTime() + h * 60 * 60 * 1000);
      const sql = limite.getTime() >= AHORA.getTime() && limite.getTime() <= lte.getTime();
      expect(plazoPorVencer(limite, AHORA, UMBRALES), `h=${h}`).toBe(sql);
    }
  });

  it("el dashboard usa la misma ventana (condicionPorVencer)", () => {
    const cond = condicionPorVencer(AHORA, UMBRALES) as unknown as { fecha_hora_limite: { lte: Date } };
    expect(cond.fecha_hora_limite.lte.getTime()).toBe(finVentanaPorVencer(AHORA, UMBRALES).getTime());
  });

  it("vencidas y por vencer no se solapan: una vencida nunca cae en la ventana", () => {
    const vencidas = condicionVencidas(AHORA) as unknown as { fecha_hora_limite: { lt: Date } };
    const porVencer = condicionPorVencer(AHORA, UMBRALES) as unknown as { fecha_hora_limite: { gte: Date } };
    expect(vencidas.fecha_hora_limite.lt.getTime()).toBe(AHORA.getTime());
    expect(porVencer.fecha_hora_limite.gte.getTime()).toBe(AHORA.getTime());
  });
});
