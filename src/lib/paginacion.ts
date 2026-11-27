// Paginación compartida: lectura de page/pageSize de la URL y datos de navegación para la UI.
import { leerEntero } from "./query";

export const PAGE_SIZE_DEFECTO = 20;
export const PAGE_SIZE_MAXIMO = 100;
// Tope de page: con pageSize <= 100, skip = (page - 1) * pageSize queda acotado a 1e8 (sin desbordar el OFFSET).
export const PAGE_MAXIMA = 1_000_000;

// page entre 1 y PAGE_MAXIMA; pageSize entre 1 y PAGE_SIZE_MAXIMO. Fuera de rango → error por campo (la ruta responde 422).
// Devuelve siempre valores usables (los de defecto si hay error) junto a `errors`. `defecto`: pageSize sin valor en la URL
// (PAGE_SIZE_DEFECTO si no se indica).
export function leerPaginacion(
  sp: URLSearchParams,
  { defecto = PAGE_SIZE_DEFECTO }: { defecto?: number } = {},
): { page: number; pageSize: number; errors: Record<string, string> } {
  const page = leerEntero(sp, "page", { min: 1, max: PAGE_MAXIMA, defecto: 1 });
  const pageSize = leerEntero(sp, "pageSize", { min: 1, max: PAGE_SIZE_MAXIMO, defecto });
  const errors: Record<string, string> = {};
  if (page.error) errors.page = /^\d+$/.test(sp.get("page") ?? "") ? "Número de página fuera de rango" : "Número no válido";
  if (pageSize.error) errors.pageSize = pageSize.error;
  return { page: page.valor, pageSize: pageSize.valor, errors };
}

export type RangoPagina = {
  paginas: number; // al menos 1, aunque no haya filas
  desde: number; // primer elemento mostrado (1-based); 0 si la página está vacía
  hasta: number; // último elemento mostrado; 0 si la página está vacía
  anterior: number | null;
  siguiente: number | null;
};

// Navegación de una página: total de paginas, rango de elementos y páginas adyacentes.
export function rangoPagina({ total, page, pageSize }: { total: number; page: number; pageSize: number }): RangoPagina {
  const paginas = Math.max(1, Math.ceil(total / pageSize));
  const inicio = (page - 1) * pageSize;
  const hayFilas = inicio < total;
  return {
    paginas,
    desde: hayFilas ? inicio + 1 : 0,
    hasta: hayFilas ? Math.min(total, inicio + pageSize) : 0,
    anterior: page > 1 ? page - 1 : null,
    siguiente: page < paginas ? page + 1 : null,
  };
}
