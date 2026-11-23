export type CodigoDominio =
  | "VALIDACION"
  | "TRANSICION_INVALIDA"
  | "MOTIVO_REQUERIDO"
  | "NO_EDITABLE"
  | "NO_ENCONTRADO"
  | "CONFLICTO"
  | "NO_VERIFICADO";

// Error de dominio: la capa HTTP lo mapea (422 validación/motivo, 409 transición/conflicto, 404 no encontrado).
export class ErrorDominio extends Error {
  constructor(
    readonly codigo: CodigoDominio,
    mensaje: string,
    readonly errores?: Record<string, string>,
  ) {
    super(mensaje);
    this.name = "ErrorDominio";
  }
}
