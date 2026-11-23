// Convierte los searchParams de Next (Record) en URLSearchParams para leer con @/lib/query (leerTexto, leerEntero...).
// Un parámetro repetido (array) toma su primer valor, como hacía texto().
export function enUrlParams(sp: Record<string, string | string[] | undefined>): URLSearchParams {
  const p = new URLSearchParams();
  for (const [clave, valor] of Object.entries(sp)) {
    const v = Array.isArray(valor) ? valor[0] : valor;
    if (v !== undefined) p.set(clave, v);
  }
  return p;
}
