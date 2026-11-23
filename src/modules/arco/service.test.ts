import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ErrorDominio } from "../rat/errors";
import { cambiarEstadoArco } from "./service";

// G: cambio de estado con UPDATE condicionado (updateMany). Sin base de datos: el cliente de Prisma se simula.
function dbSimulada(count: number) {
  const actual = {
    solicitud_arco_id: "ARCO-1",
    estado_arco_id: "RECIBIDA",
    activo: true,
    usuario_activo_id: "USR-1",
    justificativo: null,
  };
  const tx = {
    solicitud_arco: {
      findUnique: vi.fn().mockResolvedValue(actual),
      updateMany: vi.fn().mockResolvedValue({ count }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...actual, estado_arco_id: "EN_PROCESO" }),
    },
    historial_solicitud_arco: { create: vi.fn().mockResolvedValue({}) },
    auditoria: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaClient;
  return { db, tx };
}

describe("cambiarEstadoArco (G: concurrencia)", () => {
  it("el UPDATE va condicionado al estado leído y a la toma de quien llama", async () => {
    const { db, tx } = dbSimulada(1);
    const r = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1");
    expect(tx.solicitud_arco.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { solicitud_arco_id: "ARCO-1", estado_arco_id: "RECIBIDA", activo: true, usuario_activo_id: "USR-1" },
        data: expect.objectContaining({ estado_arco_id: "EN_PROCESO" }),
      }),
    );
    expect(r.estado_arco_id).toBe("EN_PROCESO");
  });

  it("si count es 0 (otra petición cambió la solicitud), lanza CONFLICTO (409) y no escribe historial", async () => {
    const { db, tx } = dbSimulada(0);
    const error = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDominio);
    expect(error).toMatchObject({ codigo: "CONFLICTO", message: "La solicitud cambió; recarga la página" });
    expect(tx.historial_solicitud_arco.create).not.toHaveBeenCalled();
    expect(tx.auditoria.create).not.toHaveBeenCalled();
  });
});
