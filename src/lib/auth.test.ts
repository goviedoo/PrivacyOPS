import { describe, expect, it } from "vitest";
import { conOrigenValido, conSesion, origenPermitido } from "./auth";

const ORIGEN = "http://localhost:3100";
const pedido = (method: string, headers: Record<string, string> = {}) =>
  new Request(`${ORIGEN}/api/v1/x`, { method, headers });

describe("origenPermitido (CSRF por cabecera Origin)", () => {
  it("GET y HEAD siempre pasan, aunque el Origin sea ajeno", () => {
    expect(origenPermitido(pedido("GET", { origin: "https://evil.example" }))).toBe(true);
    expect(origenPermitido(pedido("HEAD", { origin: "https://evil.example" }))).toBe(true);
  });

  it("una mutación sin cabecera Origin pasa (clientes no navegador y tests)", () => {
    expect(origenPermitido(pedido("POST"))).toBe(true);
    expect(origenPermitido(pedido("PATCH"))).toBe(true);
  });

  it("una mutación con Origin igual al de la petición pasa", () => {
    expect(origenPermitido(pedido("POST", { origin: ORIGEN }))).toBe(true);
    expect(origenPermitido(pedido("DELETE", { origin: ORIGEN }))).toBe(true);
  });

  it("una mutación con Origin distinto, de otro puerto o 'null' se rechaza", () => {
    expect(origenPermitido(pedido("POST", { origin: "https://evil.example" }))).toBe(false);
    expect(origenPermitido(pedido("PUT", { origin: "http://localhost:3000" }))).toBe(false);
    expect(origenPermitido(pedido("POST", { origin: "null" }))).toBe(false);
  });
});

describe("conOrigenValido y conSesion", () => {
  const ok = async () => new Response("ejecutado", { status: 200 });

  it("con Origin ajeno responde 403 {error:'Origen no permitido'} sin ejecutar el handler", async () => {
    let llamado = false;
    const h = async () => {
      llamado = true;
      return new Response("ejecutado");
    };
    const r = await conOrigenValido(h)(pedido("POST", { origin: "https://evil.example" }), undefined);
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: "Origen no permitido" });
    expect(llamado).toBe(false);
  });

  it("conSesion aplica la misma regla antes de mirar la sesión (403, no 401)", async () => {
    const r = await conSesion(ok)(pedido("PATCH", { origin: "https://evil.example" }), {});
    expect(r.status).toBe(403);
    expect(await r.json()).toEqual({ error: "Origen no permitido" });
  });

  it("conSesion con Origin válido y sin cookie responde 401 (la regla de origen no sustituye a la sesión)", async () => {
    const r = await conSesion(ok)(pedido("POST", { origin: ORIGEN }), {});
    expect(r.status).toBe(401);
  });
});

describe("origenPermitido detrás de un túnel o proxy", () => {
  const PUBLICO = "demo.trycloudflare.com";
  it("acepta el Origin público cuando el proxy reenvía Host o X-Forwarded-Host", () => {
    expect(origenPermitido(pedido("POST", { origin: `https://${PUBLICO}`, host: PUBLICO }))).toBe(true);
    expect(origenPermitido(pedido("POST", { origin: `https://${PUBLICO}`, "x-forwarded-host": PUBLICO }))).toBe(true);
  });
  it("sigue rechazando un Origin ajeno aunque venga por el proxy", () => {
    expect(origenPermitido(pedido("POST", { origin: "https://evil.example", "x-forwarded-host": PUBLICO }))).toBe(false);
  });
});
