import { compare, hash } from "bcryptjs";
import type { PrismaClient } from "@prisma/client";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { autenticar, DURACION_BLOQUEO_MS, MAX_INTENTOS } from "./auth";

// compare envuelto para comprobar que con cuenta bloqueada no se llama a bcrypt.
vi.mock("bcryptjs", async (orig) => {
  const m = await orig<typeof import("bcryptjs")>();
  return { ...m, compare: vi.fn(m.compare) };
});

// Unitarios de la regla de bloqueo: BD simulada en memoria con la forma de Prisma que usa autenticar.
type Fila = {
  usuario_id: string;
  correo_electronico: string;
  password_hash: string;
  activo: boolean;
  intentos_fallidos: number;
  bloqueado_hasta: Date | null;
};

const PASS = "clave-bloqueo-123";
const AHORA = new Date("2026-11-23T12:00:00.000Z");
let filas: Fila[] = [];
let hashBueno = "";

// Simula solo lo que usa autenticar: findUnique, update (con increment o set) y updateMany (con gte).
function dbFalsa() {
  const buscar = (where: { usuario_id?: string; correo_electronico?: string }) =>
    filas.find((f) => (where.usuario_id ? f.usuario_id === where.usuario_id : f.correo_electronico === where.correo_electronico));
  const db = {
    usuario_administrador: {
      findUnique: async ({ where }: { where: { correo_electronico: string } }) => {
        const f = buscar(where);
        return f ? { ...f } : null;
      },
      update: async ({ where, data }: { where: { usuario_id: string }; data: Record<string, unknown> }) => {
        const f = buscar(where)!;
        const inc = data.intentos_fallidos as { increment?: number } | undefined;
        if (inc?.increment) f.intentos_fallidos += inc.increment;
        if ("intentos_fallidos" in data && typeof data.intentos_fallidos === "number") f.intentos_fallidos = data.intentos_fallidos;
        if ("bloqueado_hasta" in data) f.bloqueado_hasta = data.bloqueado_hasta as Date | null;
        return { ...f };
      },
      updateMany: async ({ where, data }: { where: { usuario_id: string; intentos_fallidos?: { gte: number } }; data: Record<string, unknown> }) => {
        const f = buscar(where);
        if (!f || (where.intentos_fallidos && f.intentos_fallidos < where.intentos_fallidos.gte)) return { count: 0 };
        f.intentos_fallidos = data.intentos_fallidos as number;
        f.bloqueado_hasta = data.bloqueado_hasta as Date;
        return { count: 1 };
      },
    },
  };
  return db as unknown as PrismaClient;
}

const cuenta = (extra: Partial<Fila> = {}): Fila => ({
  usuario_id: "USR-U",
  correo_electronico: "u@rat.local",
  password_hash: hashBueno,
  activo: true,
  intentos_fallidos: 0,
  bloqueado_hasta: null,
  ...extra,
});

beforeEach(async () => {
  hashBueno = await hash(PASS, 4);
  filas = [cuenta()];
});

describe("regla de bloqueo por intentos (autenticar)", () => {
  it("los fallos 1 y 2 devuelven credenciales y solo incrementan el contador", async () => {
    const db = dbFalsa();
    for (let i = 1; i <= 2; i++) {
      const r = await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
      expect(r).toEqual({ ok: false, motivo: "credenciales", usuarioId: "USR-U" });
    }
    expect(filas[0].intentos_fallidos).toBe(2);
    expect(filas[0].bloqueado_hasta).toBeNull();
  });

  it("el tercer fallo bloquea 15 minutos y reinicia el contador", async () => {
    const db = dbFalsa();
    for (let i = 0; i < MAX_INTENTOS; i++) await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
    expect(filas[0].intentos_fallidos).toBe(0);
    expect(filas[0].bloqueado_hasta?.getTime()).toBe(AHORA.getTime() + DURACION_BLOQUEO_MS);
  });

  it("con la cuenta bloqueada responde 'bloqueada' sin comprobar la contraseña (ni siquiera la buena)", async () => {
    filas[0].bloqueado_hasta = new Date(AHORA.getTime() + 60_000);
    vi.mocked(compare).mockClear();
    const r = await autenticar(dbFalsa(), "u@rat.local", PASS, AHORA);
    expect(r).toEqual({ ok: false, motivo: "bloqueada", usuarioId: "USR-U" });
    expect(compare).not.toHaveBeenCalled();
  });

  it("un bloqueo que ya caducó no impide entrar y limpia el bloqueo", async () => {
    filas[0].bloqueado_hasta = new Date(AHORA.getTime() - 1);
    filas[0].intentos_fallidos = 0;
    const r = await autenticar(dbFalsa(), "u@rat.local", PASS, AHORA);
    expect(r.ok).toBe(true);
    expect(filas[0].bloqueado_hasta).toBeNull();
  });

  it("un bloqueo caducado con contraseña mala vuelve a contar desde cero", async () => {
    filas[0].bloqueado_hasta = new Date(AHORA.getTime() - 1);
    const r = await autenticar(dbFalsa(), "u@rat.local", "mala-mala-mala", AHORA);
    expect(r).toEqual({ ok: false, motivo: "credenciales", usuarioId: "USR-U" });
    expect(filas[0].intentos_fallidos).toBe(1);
  });

  it("un login correcto antes del bloqueo reinicia el contador", async () => {
    const db = dbFalsa();
    await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
    await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
    const r = await autenticar(db, "u@rat.local", PASS, AHORA);
    expect(r.ok).toBe(true);
    expect(filas[0].intentos_fallidos).toBe(0);
    expect(filas[0].bloqueado_hasta).toBeNull();
    // Tras el reinicio, dos fallos más no bloquean.
    await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
    await autenticar(db, "u@rat.local", "mala-mala-mala", AHORA);
    expect(filas[0].bloqueado_hasta).toBeNull();
  });

  it("cuenta inactiva con contraseña correcta: fallo genérico que también cuenta", async () => {
    filas[0].activo = false;
    const r = await autenticar(dbFalsa(), "u@rat.local", PASS, AHORA);
    expect(r).toEqual({ ok: false, motivo: "credenciales", usuarioId: "USR-U" });
    expect(filas[0].intentos_fallidos).toBe(1);
  });

  it("correo inexistente: motivo 'inexistente', sin bloqueo ni escrituras, aunque se repita", async () => {
    const db = dbFalsa();
    for (let i = 0; i < MAX_INTENTOS + 2; i++) {
      expect(await autenticar(db, "nadie@rat.local", "mala-mala-mala", AHORA)).toEqual({ ok: false, motivo: "inexistente" });
    }
    expect(filas[0].intentos_fallidos).toBe(0);
    expect(filas[0].bloqueado_hasta).toBeNull();
  });
});
