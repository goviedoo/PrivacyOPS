// Campos obligatorios por destino (SPEC §4). Sin dependencias de Prisma: lo usan validation.ts y el formulario.
export const REQUERIDOS_BORRADOR = [
  "proceso", "actividad", "descripcion", "areaPropietaria", "finalidadId",
  "categoriaTitularId", "categoriaDatoMaxId", "origenDatos", "medioInformacion",
] as const;
export const REQUERIDOS_EN_REVISION = [
  "baseLicitudConfirmada", "fundamentoLicitud", "plazoConservacionConfirmado", "canalDerechos",
] as const;
export const REQUERIDOS_APROBADO = ["evidenciaLicitud", "validadoPorCargo", "fechaUltimaRevision"] as const;
