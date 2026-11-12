import type { EstadoRegistro } from "@prisma/client";
import { ErrorDominio } from "./errors";

export type Estado = EstadoRegistro;

// SPEC §3: sólo estas transiciones. `motivo` = exigido por la regla.
const TRANSICIONES: Record<Estado, { a: Estado; motivo: boolean }[]> = {
  BORRADOR: [{ a: "EN_REVISION", motivo: false }],
  EN_REVISION: [
    { a: "APROBADO", motivo: false },
    { a: "BORRADOR", motivo: true },
  ],
  APROBADO: [{ a: "DESACTIVADO", motivo: true }],
  DESACTIVADO: [],
};

export function transicionar(de: Estado, a: Estado, motivo?: string | null) {
  const regla = TRANSICIONES[de].find((t) => t.a === a);
  if (!regla) throw new ErrorDominio("TRANSICION_INVALIDA", `No se puede pasar de ${de} a ${a}`);
  const m = motivo?.trim() || null;
  if (regla.motivo && !m) throw new ErrorDominio("MOTIVO_REQUERIDO", `Pasar a ${a} exige motivo`);
  return { de, a, motivo: m };
}

// Estado en que queda un RAT tras una edición: APROBADO vuelve a revisión; DESACTIVADO no admite edición.
export function estadoAlEditar(actual: Estado): "BORRADOR" | "EN_REVISION" {
  if (actual === "DESACTIVADO") throw new ErrorDominio("NO_EDITABLE", "Un RAT desactivado no se edita");
  return actual === "APROBADO" ? "EN_REVISION" : actual;
}
