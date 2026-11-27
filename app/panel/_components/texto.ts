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

// Días hasta un vencimiento: "vence hoy", "vence mañana", "vence en 3 días", "vencida ayer", "vencida hace 2 días".
// Las palabras cambian según lo que vence: una acción "vencida" (por defecto) o un RAT "Vencido" (HU-20, al inicio de línea).
export const PALABRAS_RAT = { vence: "Vence", vencido: "Vencido" } as const;

export function textoVence(dias: number, { vence = "vence", vencido = "vencida" }: { vence?: string; vencido?: string } = {}): string {
  if (dias === 0) return `${vence} hoy`;
  if (dias > 0) return dias === 1 ? `${vence} mañana` : `${vence} en ${dias} días`;
  return dias === -1 ? `${vencido} ayer` : `${vencido} hace ${-dias} días`;
}

// Línea bajo la etiqueta de vencimiento: los días exactos cuando hay aviso ("Vence en 12 días · 9 dic 2026") y solo la
// fecha cuando está vigente ("Vence 9 dic 2027").
export function detalleVencimiento(aviso: { estado: string; dias: number | null }, fecha: string): string {
  if ((aviso.estado === "POR_VENCER" || aviso.estado === "VENCIDO") && aviso.dias !== null) return `${textoVence(aviso.dias, PALABRAS_RAT)} · ${fecha}`;
  return `Vence ${fecha}`;
}
