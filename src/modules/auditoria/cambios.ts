// Lectura de valor_anterior / valor_nuevo de la auditoría para mostrarlos como "Campo | Antes | Después".
// RAT y ARCO+ guardan JSON con nombres de columna y solo los campos que cambiaron; otros módulos guardan texto libre
// ("RAT vinculados: RAT-001, RAT-002") y las filas antiguas pueden no tener nada. Solo presentación, sin lanzar errores.

export type FilaCambio = { campo: string; etiqueta: string; antes: string; despues: string };
export type NotaCambio = { campo: string; etiqueta: string; texto: string };

export type Cambios =
  | { tipo: "campos"; filas: FilaCambio[]; notas: NotaCambio[] }
  | { tipo: "texto"; antes: string; despues: string };

// Claves comunes a varios módulos. Las del RAT llegan desde el formulario (etiquetasCamposRat) y tienen prioridad.
const ETIQUETAS_BASE: Record<string, string> = {
  estado_arco_id: "Estado",
  estado_base_licitud: "Estado de la base de licitud",
  estado_registro: "Estado del registro",
  motivo: "Motivo",
  justificativo: "Justificativo",
};

// Textos que acompañan al cambio (no son un campo con antes y después): van como nota bajo la tabla.
const CLAVES_NOTA = new Set(["motivo", "justificativo"]);

type Objeto = Record<string, unknown>;

// Nombre de catálogo por campo y valor: { area_propietaria_id: { "AREA-1": "Comercial" } }. Un valor sin nombre se
// muestra tal cual (p. ej. un ID borrado del catálogo).
export type NombresValor = Record<string, Record<string, string>>;

// Solo claves propias: "constructor" o "toString" no deben traer funciones del prototipo.
function propio<T>(o: Record<string, T> | undefined, k: string): T | undefined {
  return o && Object.hasOwn(o, k) ? o[k] : undefined;
}

// null: sin valor. Objeto: JSON de campos. Texto: cualquier otra cosa (JSON no objeto o texto libre).
function leer(valor: string | null | undefined): Objeto | string | null {
  if (valor == null) return null;
  const t = valor.trim();
  if (!t) return null;
  if (t.startsWith("{")) {
    try {
      const o: unknown = JSON.parse(t);
      if (o && typeof o === "object" && !Array.isArray(o)) return o as Objeto;
    } catch {
      // JSON roto (p. ej. cortado): se muestra tal cual, como texto.
    }
  }
  return valor;
}

// Valor de un campo como texto. Vacío → "" (la vista lo muestra como "—").
export function textoValor(v: unknown): string {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (typeof v === "boolean") return v ? "Sí" : "No";
  if (typeof v === "number" || typeof v === "bigint") return String(v);
  return JSON.stringify(v);
}

export function leerCambios(
  valorAnterior: string | null | undefined,
  valorNuevo: string | null | undefined,
  etiquetasCampo: Record<string, string> = {},
  nombresValor: NombresValor = {},
): Cambios | null {
  const antes = leer(valorAnterior);
  const despues = leer(valorNuevo);
  if (antes === null && despues === null) return null;

  // Si alguno es texto libre, no hay campos que emparejar: se muestran los dos textos.
  if (typeof antes === "string" || typeof despues === "string") {
    const comoTexto = (v: Objeto | string | null) => (v === null ? "" : typeof v === "string" ? v : JSON.stringify(v));
    return { tipo: "texto", antes: comoTexto(antes), despues: comoTexto(despues) };
  }

  const a = antes ?? {};
  const d = despues ?? {};
  const etiqueta = (k: string) => propio(etiquetasCampo, k) ?? propio(ETIQUETAS_BASE, k) ?? k;
  const valor = (o: Objeto, k: string) => {
    const texto = textoValor(propio(o, k));
    return (texto && propio(propio(nombresValor, k), texto)) || texto;
  };
  const filas: FilaCambio[] = [];
  const notas: NotaCambio[] = [];
  // Orden: el del valor nuevo y luego las claves que solo estén en el anterior.
  for (const campo of new Set([...Object.keys(d), ...Object.keys(a)])) {
    if (CLAVES_NOTA.has(campo)) {
      const texto = valor(d, campo) || valor(a, campo);
      if (texto) notas.push({ campo, etiqueta: etiqueta(campo), texto });
      continue;
    }
    filas.push({ campo, etiqueta: etiqueta(campo), antes: valor(a, campo), despues: valor(d, campo) });
  }
  if (!filas.length && !notas.length) return null;
  return { tipo: "campos", filas, notas };
}
