// Textos de presentación de roles y módulos. Fuente única para layout, tablas, selectores y matriz.
import type { Modulo } from "@/modules/usuarios/permisos";

// Rol como texto (nombre corto, usado en la barra lateral).
export const ROL_TEXTO: Record<string, string> = { SUPERADMIN: "Superadministrador", DPO: "Delegado de Protección de Datos", AUDITOR: "Auditor", OPERATIVO: "Operativo" };

// Rol con numeración de HU-03 (Auditor (1), Operativo (2)), para tablas y selectores.
export const ROL_ETIQUETA: Record<string, string> = { SUPERADMIN: "Superadministrador", DPO: "Delegado de Protección de Datos", AUDITOR: "Auditor (1)", OPERATIVO: "Operativo (2)" };

// Nombre de cada módulo de la matriz de permisos (HU-05).
export const NOMBRE_MODULO: Record<Modulo, string> = {
  cuentas: "Cuentas y roles",
  arco: "Solicitudes ARCO+",
  rat: "RAT",
  riesgos: "Riesgos, KPIs y mitigación",
  incidentes: "Incidentes",
  reportes: "Reportes",
  auditoria: "Auditoría",
  dashboard: "Dashboard",
};

// Etiqueta de un rol. numerado: "Auditor (1)" (tablas, selectores y matriz de HU-03); si no, el nombre corto.
export function rolEtiqueta(rol: string, { numerado = false }: { numerado?: boolean } = {}): string {
  return (numerado ? ROL_ETIQUETA : ROL_TEXTO)[rol] ?? rol;
}
