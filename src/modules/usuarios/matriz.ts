// HU-05: matriz de permisos del MVP (fuente de verdad). Módulo puro, sin dependencias de servidor:
// lo usan los route handlers (vía permisos.ts), los indicadores del dashboard y la UI.

export const MODULOS = ["cuentas", "arco", "rat", "riesgos", "incidentes", "reportes", "auditoria", "dashboard"] as const;
export type Modulo = (typeof MODULOS)[number];

// consultar = ver (listas y detalle); gestionar = crear, editar, asignar responsables y cambiar estado.
export const ACCIONES = ["consultar", "gestionar"] as const;
export type Accion = (typeof ACCIONES)[number];

export const ROLES = ["SUPERADMIN", "DPO", "AUDITOR", "OPERATIVO"] as const;
export type Rol = (typeof ROLES)[number];

const GESTION: readonly Accion[] = ["consultar", "gestionar"]; // "Total" o "Gestión" de la matriz
const CONSULTA: readonly Accion[] = ["consultar"];
const NADA: readonly Accion[] = [];

// Columna "Superadministrador" = Total; "DPO" = Total igual que el Superadministrador; "Auditor" y "Operativo" según HU-05 criterio 3.
export const MATRIZ: Record<Rol, Record<Modulo, readonly Accion[]>> = {
  SUPERADMIN: { cuentas: GESTION, arco: GESTION, rat: GESTION, riesgos: GESTION, incidentes: GESTION, reportes: GESTION, auditoria: GESTION, dashboard: GESTION },
  DPO: { cuentas: GESTION, arco: GESTION, rat: GESTION, riesgos: GESTION, incidentes: GESTION, reportes: GESTION, auditoria: GESTION, dashboard: GESTION },
  AUDITOR: { cuentas: NADA, arco: CONSULTA, rat: GESTION, riesgos: GESTION, incidentes: GESTION, reportes: GESTION, auditoria: CONSULTA, dashboard: CONSULTA },
  OPERATIVO: { cuentas: NADA, arco: GESTION, rat: NADA, riesgos: NADA, incidentes: NADA, reportes: NADA, auditoria: NADA, dashboard: CONSULTA },
};

// Rol como texto (viene de la BD): un rol desconocido no tiene permisos.
export function puede(rol: string, modulo: Modulo, accion: Accion): boolean {
  if (!Object.hasOwn(MATRIZ, rol)) return false;
  return MATRIZ[rol as Rol][modulo]?.includes(accion) ?? false;
}

// Entidad con la que se guarda un módulo en auditoria.entidad. Unificado: las cuentas se auditan como "usuario"
// en todas las escrituras (CREAR_USUARIO, CAMBIAR_ROL, ... y las denegaciones DENEGADO), así que el filtro
// por módulo "cuentas" consulta la entidad "usuario". El resto de módulos usan su propio nombre.
export const ENTIDAD_POR_MODULO: Record<Modulo, string> = {
  cuentas: "usuario",
  arco: "arco",
  rat: "rat",
  riesgos: "riesgos",
  incidentes: "incidentes",
  reportes: "reportes",
  auditoria: "auditoria",
  dashboard: "dashboard",
};

// Un valor que no es módulo se devuelve tal cual (nunca undefined: un filtro sin valor no filtraría nada).
export function entidadDeModulo(modulo: string): string {
  return Object.hasOwn(ENTIDAD_POR_MODULO, modulo) ? ENTIDAD_POR_MODULO[modulo as Modulo] : modulo;
}

// Valores que acepta el filtro `modulo` de la consulta de auditoría (los mismos que MODULOS).
export const ENTIDADES_AUDITADAS = MODULOS;
