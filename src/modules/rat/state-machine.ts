import { ESTADO, type EstadoRegistro } from "./dominios";
import { ErrorDominio } from "./errors";

export type Estado = EstadoRegistro;

// SPEC §3: sólo estas transiciones. `motivo` = exigido por la regla.
const TRANSICIONES: Record<Estado, { a: Estado; motivo: boolean }[]> = {
  [ESTADO.BORRADOR]: [{ a: ESTADO.EN_REVISION, motivo: false }],
  [ESTADO.EN_REVISION]: [
    { a: ESTADO.VALIDADO, motivo: false },
    { a: ESTADO.BORRADOR, motivo: true },
  ],
  [ESTADO.VALIDADO]: [{ a: ESTADO.DADO_DE_BAJA, motivo: true }],
  [ESTADO.DADO_DE_BAJA]: [],
};

export function transicionar(de: Estado, a: Estado, motivo?: string | null) {
  const regla = TRANSICIONES[de].find((t) => t.a === a);
  if (!regla) throw new ErrorDominio("TRANSICION_INVALIDA", `No se puede pasar de ${de} a ${a}`);
  const m = motivo?.trim() || null;
  if (regla.motivo && !m) throw new ErrorDominio("MOTIVO_REQUERIDO", `Pasar a ${a} exige motivo`);
  return { de, a, motivo: m };
}

// Estado en que queda un RAT tras una edición: Validado vuelve a revisión; Dado de baja no admite edición.
export function estadoAlEditar(actual: Estado): typeof ESTADO.BORRADOR | typeof ESTADO.EN_REVISION {
  if (actual === ESTADO.DADO_DE_BAJA) throw new ErrorDominio("NO_EDITABLE", "Un RAT dado de baja no se edita");
  return actual === ESTADO.VALIDADO ? ESTADO.EN_REVISION : actual;
}
