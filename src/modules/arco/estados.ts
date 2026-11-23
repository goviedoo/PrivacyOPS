// Máquina de estados de la solicitud ARCO (estados_solicitud_arco, db/02-seed.sql).
// Transiciones según el mockup (PRIVACY OPS — Mockup MVP, pág. 8): Rechazada puede cerrarse; sólo Cerrada es terminal.

export const ESTADOS_ARCO = ["RECIBIDA", "EN_PROCESO", "RESPONDIDA", "CERRADA", "RECHAZADA"] as const;
export type EstadoArco = (typeof ESTADOS_ARCO)[number];

export const TRANSICIONES: Record<EstadoArco, readonly EstadoArco[]> = {
  RECIBIDA: ["EN_PROCESO", "RECHAZADA"],
  EN_PROCESO: ["RESPONDIDA", "RECHAZADA"],
  RESPONDIDA: ["CERRADA"],
  RECHAZADA: ["CERRADA"],
  CERRADA: [],
};

// La BD (trigger fn_valida_justificativo_arco) exige justificativo para Cerrada y Rechazada;
// la aplicación también lo exige para Respondida (la respuesta al titular).
export const ESTADOS_CON_JUSTIFICATIVO: readonly EstadoArco[] = ["RESPONDIDA", "CERRADA", "RECHAZADA"];

export const siguientesEstados = (desde: string): readonly EstadoArco[] =>
  (TRANSICIONES as Record<string, readonly EstadoArco[]>)[desde] ?? [];

export const puedeTransicionar = (desde: string, hasta: string): boolean =>
  siguientesEstados(desde).includes(hasta as EstadoArco);
