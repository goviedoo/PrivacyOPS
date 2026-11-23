// Reglas de validación compartidas (correo). Fuente única: ARCO, usuarios y login usan estas funciones.

// Formato de correo del proyecto: algo@algo.algo, sin espacios.
export const REGEX_CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export const CORREO_MAX = 255;

// Normaliza para guardar y comparar: sin espacios alrededor y en minúsculas.
export function normalizarCorreo(s: string): string {
  return s.trim().toLowerCase();
}

// Mensaje de error del correo, o null si es válido. Vacío = "Obligatorio".
export function validarCorreo(s: unknown): string | null {
  const correo = typeof s === "string" ? s.trim() : "";
  if (!correo) return "Obligatorio";
  if (correo.length > CORREO_MAX || !REGEX_CORREO.test(correo)) return "Correo no válido";
  return null;
}
