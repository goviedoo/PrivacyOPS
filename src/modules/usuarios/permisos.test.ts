import { describe, expect, it } from "vitest";
import { ACCIONES, MATRIZ, MODULOS, puede, ROLES } from "./permisos";

// HU-05 criterio 3: matriz del MVP. Cada celda dice qué acciones permite el rol sobre el módulo.
describe("matriz de permisos (HU-05)", () => {
  it("el Superadministrador y el DPO tienen total sobre todos los módulos", () => {
    for (const r of ["SUPERADMIN", "DPO"] as const) for (const m of MODULOS) for (const a of ACCIONES) expect(puede(r, m, a)).toBe(true);
  });

  it("cuentas y roles: Superadministrador y DPO; Auditor y Operativo no", () => {
    expect(puede("DPO", "cuentas", "gestionar")).toBe(true);
    expect(puede("AUDITOR", "cuentas", "consultar")).toBe(false);
    expect(puede("OPERATIVO", "cuentas", "consultar")).toBe(false);
  });

  it("ARCO+: el Auditor solo consulta; el Operativo gestiona (tomar, liberar, estado)", () => {
    expect(puede("AUDITOR", "arco", "consultar")).toBe(true);
    expect(puede("AUDITOR", "arco", "gestionar")).toBe(false);
    expect(puede("OPERATIVO", "arco", "consultar")).toBe(true);
    expect(puede("OPERATIVO", "arco", "gestionar")).toBe(true);
  });

  it("RAT: el Auditor gestiona; el Operativo no tiene acceso", () => {
    expect(puede("AUDITOR", "rat", "gestionar")).toBe(true);
    expect(puede("OPERATIVO", "rat", "consultar")).toBe(false);
    expect(puede("OPERATIVO", "rat", "gestionar")).toBe(false);
  });

  it("riesgos, incidentes y reportes: el Auditor gestiona; el Operativo no", () => {
    for (const m of ["riesgos", "incidentes", "reportes"] as const) {
      expect(puede("AUDITOR", m, "gestionar")).toBe(true);
      expect(puede("OPERATIVO", m, "consultar")).toBe(false);
    }
  });

  it("auditoría: el Auditor solo consulta; el Operativo no", () => {
    expect(puede("AUDITOR", "auditoria", "consultar")).toBe(true);
    expect(puede("AUDITOR", "auditoria", "gestionar")).toBe(false);
    expect(puede("OPERATIVO", "auditoria", "consultar")).toBe(false);
  });

  it("dashboard: los tres roles consultan; nadie gestiona salvo el Superadministrador", () => {
    expect(puede("AUDITOR", "dashboard", "consultar")).toBe(true);
    expect(puede("OPERATIVO", "dashboard", "consultar")).toBe(true);
    expect(puede("AUDITOR", "dashboard", "gestionar")).toBe(false);
    expect(puede("OPERATIVO", "dashboard", "gestionar")).toBe(false);
  });

  it("un rol desconocido o vacío no tiene permisos", () => {
    expect(puede("INVENTADO", "rat", "consultar")).toBe(false);
    expect(puede("", "arco", "consultar")).toBe(false);
    expect(puede("__proto__", "arco", "consultar")).toBe(false);
  });

  it("la matriz cubre todos los roles y módulos", () => {
    for (const r of ROLES) for (const m of MODULOS) expect(MATRIZ[r][m]).toBeDefined();
  });
});
