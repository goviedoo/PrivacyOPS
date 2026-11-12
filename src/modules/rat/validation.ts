import {
  REQUERIDOS_APROBADO,
  REQUERIDOS_BORRADOR,
  REQUERIDOS_EN_REVISION,
} from "./requeridos";
import {
  BaseLicitud,
  EstadoActividad,
  EstadoInfoLicitud,
  MecanismoTransferencia,
  MedioInformacion,
  OrigenDatos,
  SiNoPendiente,
} from "@prisma/client";

export { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION };

export type DestinoValidacion = "BORRADOR" | "EN_REVISION" | "APROBADO";

// Formato aquí; existencia en catálogo se valida en service.ts (exigirCatalogos).
const FK_CAMPOS = ["finalidadId", "categoriaTitularId", "categoriaDatoMaxId"] as const;
const ENUMS: Record<string, string[]> = {
  estadoActividad: Object.values(EstadoActividad),
  estadoInfoLicitud: Object.values(EstadoInfoLicitud),
  baseLicitudConfirmada: Object.values(BaseLicitud),
  origenDatos: Object.values(OrigenDatos),
  medioInformacion: Object.values(MedioInformacion),
  decisionesAutomatizadas: Object.values(SiNoPendiente),
  granEscala: Object.values(SiNoPendiente),
  usaIA: Object.values(SiNoPendiente),
  intervienenTerceros: Object.values(SiNoPendiente),
  transferenciaInternacional: Object.values(SiNoPendiente),
  mecanismoTransferencia: Object.values(MecanismoTransferencia),
};

export function vacio(v: unknown): boolean {
  return v == null || (typeof v === "string" && v.trim() === "");
}

// Acepta Date o "YYYY-MM-DD"; rechaza fechas inexistentes como 2026-02-30.
export function parseFecha(v: unknown): Date | null {
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v;
  if (typeof v !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T00:00:00Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}

export function validarRat(datos: Record<string, unknown>, destino: DestinoValidacion): Record<string, string> {
  const requeridos: readonly string[] = [
    ...REQUERIDOS_BORRADOR,
    ...(destino !== "BORRADOR" ? REQUERIDOS_EN_REVISION : []),
    ...(destino === "APROBADO" ? REQUERIDOS_APROBADO : []),
  ];
  const errores: Record<string, string> = {};
  for (const c of requeridos) if (vacio(datos[c])) errores[c] = "Obligatorio";
  for (const [campo, valores] of Object.entries(ENUMS)) {
    const v = datos[campo];
    if (v != null && !valores.includes(v as string)) errores[campo] = "Valor no válido";
  }
  for (const c of FK_CAMPOS) {
    const v = datos[c];
    if (v != null && !(Number.isInteger(v) && (v as number) > 0)) errores[c] = "Selecciona una opción válida";
  }
  if (datos.fechaUltimaRevision != null && parseFecha(datos.fechaUltimaRevision) === null) {
    errores.fechaUltimaRevision = "Fecha no válida";
  }
  return errores;
}
