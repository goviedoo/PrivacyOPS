// "1 crítico" / "3 críticos": cifra con la palabra en singular o plural.
export function plural(n: number, singular: string, pluralTexto = `${singular}s`): string {
  return `${n.toLocaleString("es-CL")} ${n === 1 ? singular : pluralTexto}`;
}

// Días desde un hecho: "hoy", "ayer", "hace 4 días".
export function haceDias(dias: number): string {
  if (dias <= 0) return "hoy";
  if (dias === 1) return "ayer";
  return `hace ${dias} días`;
}

// Días hasta un término: "vence hoy", "vence en 3 días", "vencida hace 2 días".
export function textoTermino(dias: number): string {
  if (dias === 0) return "vence hoy";
  if (dias > 0) return dias === 1 ? "vence mañana" : `vence en ${dias} días`;
  return dias === -1 ? "vencida ayer" : `vencida hace ${-dias} días`;
}
