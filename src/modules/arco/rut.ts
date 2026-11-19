// RUT chileno: formato canónico "12345678-5" (cuerpo sin puntos + guion + dígito verificador).
// El dígito verificador se calcula con módulo 11 (series 2..7 desde la derecha); K vale 10.

// Quita puntos, espacios y guiones intermedios; deja el dígito verificador en mayúscula.
// Devuelve null si el texto no tiene la forma cuerpo + DV.
export function normalizarRut(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const limpio = v.replace(/[.\s-]/g, "").toUpperCase();
  const m = limpio.match(/^(\d{7,8})([0-9K])$/);
  return m ? `${m[1]}-${m[2]}` : null;
}

export function digitoVerificador(cuerpo: string): string {
  let suma = 0;
  let serie = 2;
  for (let i = cuerpo.length - 1; i >= 0; i--) {
    suma += Number(cuerpo[i]) * serie;
    serie = serie === 7 ? 2 : serie + 1;
  }
  const resto = 11 - (suma % 11);
  if (resto === 11) return "0";
  if (resto === 10) return "K";
  return String(resto);
}

// true si el RUT tiene formato válido y el dígito verificador coincide.
export function rutValido(v: unknown): boolean {
  const canon = normalizarRut(v);
  if (!canon) return false;
  const [cuerpo, dv] = canon.split("-");
  return digitoVerificador(cuerpo) === dv;
}
