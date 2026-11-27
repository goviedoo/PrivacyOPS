import type { PrismaClient } from "@prisma/client";
import { describe, expect, it, vi } from "vitest";
import { ErrorDominio } from "../rat/errors";
import { cambiarEstadoArco } from "./service";

// G: cambio de estado con UPDATE condicionado (updateMany). Sin base de datos: el cliente de Prisma se simula.
// `responsable` es el responsable asignado a la solicitud y `rol` el de quien llama.
function dbSimulada({ count = 1, responsable = "USR-1", rol = "OPERATIVO" }: { count?: number; responsable?: string | null; rol?: string } = {}) {
  const actual = {
    solicitud_arco_id: "ARCO-1",
    estado_arco_id: "RECIBIDA",
    responsable_id: responsable,
    justificativo: null,
  };
  const tx = {
    solicitud_arco: {
      findUnique: vi.fn().mockResolvedValue(actual),
      updateMany: vi.fn().mockResolvedValue({ count }),
      findUniqueOrThrow: vi.fn().mockResolvedValue({ ...actual, estado_arco_id: "EN_PROCESO" }),
    },
    usuario_administrador: { findUnique: vi.fn().mockResolvedValue({ tipo_rol: rol }) },
    historial_solicitud_arco: { create: vi.fn().mockResolvedValue({}) },
    auditoria: { create: vi.fn().mockResolvedValue({}) },
  };
  const db = { $transaction: (fn: (t: typeof tx) => unknown) => fn(tx) } as unknown as PrismaClient;
  return { db, tx };
}

describe("cambiarEstadoArco (G: concurrencia)", () => {
  it("el UPDATE va condicionado al estado leído", async () => {
    const { db, tx } = dbSimulada();
    const r = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1");
    expect(tx.solicitud_arco.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { solicitud_arco_id: "ARCO-1", estado_arco_id: "RECIBIDA", responsable_id: "USR-1" },
        data: expect.objectContaining({ estado_arco_id: "EN_PROCESO" }),
      }),
    );
    expect(r.estado_arco_id).toBe("EN_PROCESO");
  });

  it("si count es 0 (otra petición cambió la solicitud), lanza CONFLICTO (409) y no escribe historial", async () => {
    const { db, tx } = dbSimulada({ count: 0 });
    const error = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1").catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ErrorDominio);
    expect(error).toMatchObject({ codigo: "CONFLICTO", message: "La solicitud cambió; recarga la página" });
    expect(tx.historial_solicitud_arco.create).not.toHaveBeenCalled();
    expect(tx.auditoria.create).not.toHaveBeenCalled();
  });
});

describe("cambiarEstadoArco: solo el responsable asignado (operativo)", () => {
  it("operativo sin responsable asignado: CONFLICTO (409) y no escribe", async () => {
    const { db, tx } = dbSimulada({ responsable: null });
    const error = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1").catch((e: unknown) => e);
    expect(error).toMatchObject({ codigo: "CONFLICTO", message: "Esta solicitud aún no tiene responsable asignado" });
    expect(tx.solicitud_arco.updateMany).not.toHaveBeenCalled();
  });

  it("operativo con otro responsable asignado: CONFLICTO (409) y no escribe", async () => {
    const { db, tx } = dbSimulada({ responsable: "USR-2" });
    const error = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-1").catch((e: unknown) => e);
    expect(error).toMatchObject({ codigo: "CONFLICTO", message: "Esta solicitud está asignada a otro responsable" });
    expect(tx.solicitud_arco.updateMany).not.toHaveBeenCalled();
  });

  it("DPO sin responsable asignado puede cambiar el estado", async () => {
    const { db } = dbSimulada({ responsable: null, rol: "DPO" });
    const r = await cambiarEstadoArco(db, "ARCO-1", "EN_PROCESO", null, "USR-DPO");
    expect(r.estado_arco_id).toBe("EN_PROCESO");
  });
});
