import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as login } from "../app/api/v1/auth/login/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// Límite de intentos de login contra la BD de pruebas (rat_test). HU-01, HU-34.
const db = new PrismaClient();
const PASS = "clave-bloqueo-int-123";
const MALA = "clave-mala-999";
const ID = "LB-USR";
const CORREO = "login-bloqueo@rat.local";
const INEXISTENTE = "nadie-bloqueo@rat.local";

const pedido = (email: string, password: string) =>
  new Request("http://localhost/api/v1/auth/login", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: CORREO },
    create: { usuario_id: ID, correo_electronico: CORREO, tipo_rol: "AUDITOR", password_hash: await hash(PASS, 4), nombre: "Bloqueo Test" },
    update: {},
  });
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.usuario_administrador.update({ where: { usuario_id: ID }, data: { intentos_fallidos: 0, bloqueado_hasta: null, activo: true } });
});

afterAll(() => db.$disconnect());

const estado = () => db.usuario_administrador.findUniqueOrThrow({ where: { usuario_id: ID } });
const filasAuditoria = () => db.auditoria.findMany({ where: { usuario_id: ID }, orderBy: { fecha_hora: "asc" } });

describe("límite de intentos de login (BD real)", () => {
  it("fallos 1 y 2 responden 401; el tercero también 401 y deja la cuenta bloqueada 15 minutos", async () => {
    for (let i = 0; i < 3; i++) {
      const r = await login(pedido(CORREO, MALA));
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: "Credenciales inválidas" });
    }
    const u = await estado();
    expect(u.intentos_fallidos).toBe(0);
    const restante = (u.bloqueado_hasta!.getTime() - Date.now()) / 60_000;
    expect(restante).toBeGreaterThan(14);
    expect(restante).toBeLessThanOrEqual(15);
  });

  it("con la cuenta bloqueada, un intento con la contraseña BUENA responde 429 con el mensaje y no entra", async () => {
    for (let i = 0; i < 3; i++) await login(pedido(CORREO, MALA));
    const r = await login(pedido(CORREO, PASS));
    expect(r.status).toBe(429);
    expect(await r.json()).toEqual({ error: "Demasiados intentos fallidos. Inténtalo de nuevo en 15 minutos." });
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("auditoría: LOGIN_FALLIDO (FALLIDO) por cada fallo y LOGIN_BLOQUEADO (DENEGADO) por el rechazo; sin contraseñas", async () => {
    for (let i = 0; i < 3; i++) await login(pedido(CORREO, MALA));
    await login(pedido(CORREO, PASS));
    const filas = await filasAuditoria();
    expect(filas.map((f) => [f.accion, f.resultado])).toEqual([
      ["LOGIN_FALLIDO", "FALLIDO"],
      ["LOGIN_FALLIDO", "FALLIDO"],
      ["LOGIN_FALLIDO", "FALLIDO"],
      ["LOGIN_BLOQUEADO", "DENEGADO"],
    ]);
    const texto = JSON.stringify(filas);
    expect(texto).not.toContain(PASS);
    expect(texto).not.toContain(MALA);
  });

  it("un acierto antes del tercer fallo reinicia el contador: dos fallos más no bloquean", async () => {
    await login(pedido(CORREO, MALA));
    await login(pedido(CORREO, MALA));
    expect((await login(pedido(CORREO, PASS))).status).toBe(200);
    expect((await estado()).intentos_fallidos).toBe(0);
    expect((await login(pedido(CORREO, MALA))).status).toBe(401);
    expect((await login(pedido(CORREO, MALA))).status).toBe(401);
    const u = await estado();
    expect(u.intentos_fallidos).toBe(2);
    expect(u.bloqueado_hasta).toBeNull();
    expect((await login(pedido(CORREO, PASS))).status).toBe(200);
  });

  it("bloqueo caducado (bloqueado_hasta en el pasado): la contraseña buena vuelve a entrar y limpia el bloqueo", async () => {
    await db.usuario_administrador.update({ where: { usuario_id: ID }, data: { bloqueado_hasta: new Date(Date.now() - 60_000) } });
    const r = await login(pedido(CORREO, PASS));
    expect(r.status).toBe(200);
    const u = await estado();
    expect(u.bloqueado_hasta).toBeNull();
    expect(u.intentos_fallidos).toBe(0);
  });

  it("correo inexistente: 401 genérico en todos los intentos, sin 429 y sin auditoría", async () => {
    for (let i = 0; i < 5; i++) {
      const r = await login(pedido(INEXISTENTE, MALA));
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: "Credenciales inválidas" });
    }
    expect(await db.auditoria.count()).toBe(0);
  });

  it("cuenta inactiva: 401 genérico y auditoría LOGIN_FALLIDO; tras tres fallos, 429", async () => {
    await db.usuario_administrador.update({ where: { usuario_id: ID }, data: { activo: false } });
    for (let i = 0; i < 3; i++) {
      const r = await login(pedido(CORREO, PASS));
      expect(r.status).toBe(401);
      expect(await r.json()).toEqual({ error: "Credenciales inválidas" });
    }
    expect((await login(pedido(CORREO, PASS))).status).toBe(429);
    const filas = await filasAuditoria();
    expect(filas.filter((f) => f.accion === "LOGIN_FALLIDO" && f.resultado === "FALLIDO")).toHaveLength(3);
    expect(filas.some((f) => f.accion === "INICIO_SESION")).toBe(false);
  });
});
