// Lectura de parámetros de URL (searchParams) con validación. Cada lectura devuelve { valor, error }:
// si error está presente, la ruta responde 422 con ese mensaje por campo (errorValidacion en api.ts).

export type Lectura<T> = { valor: T; error?: string };

// Texto recortado. Ausente o vacío → undefined. Más de `max` caracteres → error (no se trunca en silencio).
export function leerTexto(sp: URLSearchParams, clave: string, max = Infinity): Lectura<string | undefined> {
  const t = sp.get(clave)?.trim();
  if (!t) return { valor: undefined };
  if (t.length > max) return { valor: undefined, error: `Máximo ${max} caracteres` };
  return { valor: t };
}

// "true" o "false". Ausente o vacío → undefined. Otro valor → error.
export function leerBooleano(sp: URLSearchParams, clave: string): Lectura<boolean | undefined> {
  const t = sp.get(clave);
  if (t === null || t === "") return { valor: undefined };
  if (t === "true") return { valor: true };
  if (t === "false") return { valor: false };
  return { valor: undefined, error: "Usa true o false" };
}

// Entero decimal sin signos ni decimales, dentro de [min, max]. Ausente → `defecto` (o min si no hay defecto).
export function leerEntero(
  sp: URLSearchParams,
  clave: string,
  { min, max, defecto }: { min: number; max?: number; defecto?: number },
): Lectura<number> {
  const t = sp.get(clave);
  const valorDefecto = defecto ?? min;
  if (t === null) return { valor: valorDefecto };
  const n = Number(t);
  const dentro = /^\d+$/.test(t) && n >= min && (max === undefined || n <= max);
  if (!dentro) return { valor: valorDefecto, error: max === undefined ? "Número no válido" : `Entre ${min} y ${max}` };
  return { valor: n };
}

// Escapa los comodines de LIKE (% _) y el propio carácter de escape (\) para que el texto del usuario se busque literal.
// MySQL usa \ como escape por defecto, así que el patrón queda válido tanto en contains como en startsWith.
export function escaparLike(s: string): string {
  return s.replace(/[\\%_]/g, "\\$&");
}
