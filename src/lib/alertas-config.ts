// Umbrales de alerta y plazos legales configurables (HU-14, HU-20). Decisión pendiente de la v2: estos valores
// son los DEFECTO del MVP y se pueden cambiar sin tocar código con variables de entorno.
//
//   PLAZO_ARCO_DIAS         Plazo de respuesta ARCO+, en días corridos desde la recepción. Defecto: 30.
//   ALERTA_ARCO_UMBRALES    Días restantes en los que se alerta una solicitud ARCO+ (lista separada por comas). Defecto: 7,3,1.
//   ALERTA_RAT_UMBRALES     Días restantes antes del vencimiento de un RAT para alertar (lista). Defecto: 60,30.
//
// Solo funciones puras: reciben el entorno como argumento para poder probarse. Se usan en servidor.

export const PLAZO_ARCO_DIAS_DEFECTO = 30;
export const ALERTA_ARCO_UMBRALES_DEFECTO = [7, 3, 1] as const;
export const ALERTA_RAT_UMBRALES_DEFECTO = [60, 30] as const;

type Entorno = Record<string, string | undefined>;

// Entero positivo o cero. Cualquier otro valor cae al defecto (no se arranca con una configuración inválida).
function leerEnteroPositivo(valor: string | undefined, defecto: number): number {
  if (valor === undefined || valor.trim() === "") return defecto;
  const n = Number(valor.trim());
  return Number.isInteger(n) && n >= 1 ? n : defecto;
}

// Lista de umbrales "7,3,1" → [7, 3, 1] (sin repetidos, de mayor a menor). Entradas inválidas se descartan;
// si no queda ninguna válida, se usa el defecto.
export function leerUmbrales(valor: string | undefined, defecto: readonly number[]): number[] {
  if (valor === undefined || valor.trim() === "") return [...defecto];
  const partes = valor.split(",").map((p) => p.trim()).filter((p) => p !== "");
  const numeros = partes.map(Number).filter((n) => Number.isInteger(n) && n >= 0);
  const unicos = [...new Set(numeros)].sort((a, b) => b - a);
  return unicos.length > 0 ? unicos : [...defecto];
}

export function plazoArcoDias(env: Entorno = process.env): number {
  return leerEnteroPositivo(env.PLAZO_ARCO_DIAS, PLAZO_ARCO_DIAS_DEFECTO);
}

export function umbralesArco(env: Entorno = process.env): number[] {
  return leerUmbrales(env.ALERTA_ARCO_UMBRALES, ALERTA_ARCO_UMBRALES_DEFECTO);
}

export function umbralesRat(env: Entorno = process.env): number[] {
  return leerUmbrales(env.ALERTA_RAT_UMBRALES, ALERTA_RAT_UMBRALES_DEFECTO);
}

// Un aviso "por vencer" aplica cuando los días restantes son ≤ al umbral más amplio configurado.
export function enVentanaDeAviso(diasRestantes: number, umbrales: readonly number[]): boolean {
  if (umbrales.length === 0) return false;
  return diasRestantes <= Math.max(...umbrales);
}

// HU-20 criterio 2 (umbrales escalonados): umbral alcanzado con `diasRestantes` días por delante, es decir, el menor
// umbral configurado que sea ≥ días restantes (12 días con [60, 30] → 30; 45 días → 60). Null si ninguno aplica
// (fuera de la ventana) o si ya venció (días negativos). No depende del orden de la lista.
export function umbralAlcanzado(diasRestantes: number, umbrales: readonly number[]): number | null {
  if (diasRestantes < 0) return null;
  const alcanzados = umbrales.filter((u) => u >= diasRestantes);
  return alcanzados.length > 0 ? Math.min(...alcanzados) : null;
}
