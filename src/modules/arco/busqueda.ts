// Búsqueda y filtros de la bandeja ARCO+ (HU-09 criterios 3 a 5, HU-35, HU-14 criterio 5).
// Módulo puro: sin Prisma en runtime (solo tipos), para probar el parseo y el where sin base de datos.
import type { Prisma } from "@prisma/client";
import { leerPaginacion } from "../../lib/paginacion";
import { claveDiaSantiago, finDiaSantiago, inicioDiaSantiago } from "../../lib/fecha";
import { leerTexto } from "../../lib/query";
import { SOLI_TIPO, type SoliTipo } from "./dominios";
import { ESTADOS_ARCO, ESTADOS_PENDIENTES, ESTADOS_POR_CERRAR, ESTADOS_SIN_PLAZO, type EstadoArco } from "./estados";
import { finVentanaPorVencer } from "./plazo";

export const PLAZOS_FILTRO = ["por_vencer", "vencida"] as const;
export type PlazoFiltro = (typeof PLAZOS_FILTRO)[number];

// Orden de la tabla. Por estado: el código interno (CERRADA, EN_PROCESO...), no el orden del flujo.
// Por plazo: primero las pendientes según su fecha límite, después las que falta cerrar y al final las cerradas.
export const ORDENES = ["plazo_asc", "fecha_asc", "fecha_desc", "estado_asc", "estado_desc"] as const;
export type Orden = (typeof ORDENES)[number];

export const ORDEN_DEFECTO: Orden = "plazo_asc";
export const MAX_CARACTERES_BUSQUEDA = 100;

// Filtros ya validados (tipos del servidor).
// Un OPERATIVO solo ve las solicitudes que tiene asignadas; los demás roles con acceso ven todas.
export const soloAsignadasA = (s: { rol: string; usuarioId: string } | null) => (s?.rol === "OPERATIVO" ? s.usuarioId : undefined);

export type FiltrosArco = {
  q?: string;
  estado?: EstadoArco;
  tipo?: SoliTipo;
  plazo?: PlazoFiltro;
  desde?: Date; // inicio del día de Santiago
  hasta?: Date; // fin del día de Santiago
  orden: Orden;
  page: number;
  pageSize: number;
  responsableId?: string; // lo fija el servidor según la sesión, nunca la URL
};

// Filtros tal como los maneja el formulario (texto y fechas YYYY-MM-DD). Es el cuerpo que envía la UI.
export type FiltrosBandeja = {
  q: string;
  estado: string;
  tipo: string;
  plazo: string;
  desde: string;
  hasta: string;
  orden: Orden;
  page: number;
};

export const FILTROS_BANDEJA_VACIOS: FiltrosBandeja = {
  q: "",
  estado: "",
  tipo: "",
  plazo: "",
  desde: "",
  hasta: "",
  orden: ORDEN_DEFECTO,
  page: 1,
};

// Una fila de la bandeja, sin datos personales del titular (minimización: el detalle sí los muestra).
export type FilaBusquedaArco = {
  solicitud_arco_id: string;
  numero_caso: string | null;
  soli_tipo: string;
  estado_arco_id: string;
  fecha_hora_creacion: Date;
  fecha_hora_limite: Date | null;
  activo: boolean;
  responsable: { nombre: string } | null;
  plazo_vencido: boolean;
  plazo_por_vencer: boolean;
};

export type ResultadoBusquedaArco = {
  items: FilaBusquedaArco[];
  total: number;
  page: number;
  pageSize: number;
  paginas: number;
};

// Misma forma en JSON (fechas como texto ISO). `ahora` es el instante del cálculo del plazo en el servidor.
export type RespuestaBusquedaArco = Omit<ResultadoBusquedaArco, "items"> & {
  ahora: string;
  items: (Omit<FilaBusquedaArco, "fecha_hora_creacion" | "fecha_hora_limite"> & {
    fecha_hora_creacion: string;
    fecha_hora_limite: string | null;
  })[];
};

export type ResultadoParseo = { valor: FiltrosArco; errores: Record<string, string> };

function enLista<T extends string>(texto: string | undefined, lista: readonly T[], campo: string, errores: Record<string, string>): T | undefined {
  if (texto === undefined) return undefined;
  if ((lista as readonly string[]).includes(texto)) return texto as T;
  errores[campo] = "Valor no válido";
  return undefined;
}

// Lee los filtros de la bandeja desde un URLSearchParams (la URL o el cuerpo de la búsqueda, ya convertido).
// Valores vacíos = sin filtro. Un valor fuera de rango no se ignora en silencio: devuelve error por campo.
export function parsearFiltrosArco(sp: URLSearchParams): ResultadoParseo {
  const errores: Record<string, string> = {};

  const q = leerTexto(sp, "q", MAX_CARACTERES_BUSQUEDA);
  if (q.error) errores.q = q.error;

  const estado = enLista(leerTexto(sp, "estado").valor, ESTADOS_ARCO, "estado", errores);
  const tipo = enLista(leerTexto(sp, "tipo").valor, SOLI_TIPO, "tipo", errores);
  const plazo = enLista(leerTexto(sp, "plazo").valor, PLAZOS_FILTRO, "plazo", errores);
  const orden = enLista(leerTexto(sp, "orden").valor, ORDENES, "orden", errores) ?? ORDEN_DEFECTO;

  const desdeTexto = leerTexto(sp, "desde").valor;
  const hastaTexto = leerTexto(sp, "hasta").valor;
  const desde = desdeTexto === undefined ? undefined : (inicioDiaSantiago(desdeTexto) ?? undefined);
  const hasta = hastaTexto === undefined ? undefined : (finDiaSantiago(hastaTexto) ?? undefined);
  if (desdeTexto !== undefined && !desde) errores.desde = "Fecha no válida";
  if (hastaTexto !== undefined && !hasta) errores.hasta = "Fecha no válida";
  if (desde && hasta && desde.getTime() > hasta.getTime()) errores.hasta = "La fecha final es anterior a la inicial";

  const paginacion = leerPaginacion(sp);
  Object.assign(errores, paginacion.errors);

  return {
    valor: {
      ...(q.valor && { q: q.valor }),
      ...(estado && { estado }),
      ...(tipo && { tipo }),
      ...(plazo && { plazo }),
      ...(desde && { desde }),
      ...(hasta && { hasta }),
      orden,
      page: paginacion.page,
      pageSize: paginacion.pageSize,
    },
    errores,
  };
}

// Convierte el cuerpo JSON de la búsqueda en URLSearchParams. Solo se aceptan texto y números; el resto es error.
// null y undefined cuentan como "sin valor".
export function aParametrosBusqueda(cuerpo: Record<string, unknown>): { sp: URLSearchParams; errores: Record<string, string> } {
  const sp = new URLSearchParams();
  const errores: Record<string, string> = {};
  for (const [clave, valor] of Object.entries(cuerpo)) {
    if (valor === null || valor === undefined) continue;
    if (typeof valor === "string" || (typeof valor === "number" && Number.isFinite(valor))) sp.set(clave, String(valor));
    else errores[clave] = "Valor no válido";
  }
  return { sp, errores };
}

// Condición SQL de los filtros. Un único where, usado por el listado y el conteo.
// La búsqueda por texto alcanza número de caso, correo del titular y nombre del titular (case-insensitive en MySQL).
export function construirWhereArco(f: Omit<FiltrosArco, "orden" | "page" | "pageSize">, ahora: Date, umbrales: readonly number[]): Prisma.solicitud_arcoWhereInput {
  const condiciones: Prisma.solicitud_arcoWhereInput[] = [];
  if (f.q) {
    condiciones.push({
      OR: [
        { numero_caso: { contains: f.q } },
        { correo_titular: { contains: f.q } },
        { titulares: { nombre_completo: { contains: f.q } } },
      ],
    });
  }
  if (f.responsableId) condiciones.push({ responsable_id: f.responsableId });
  if (f.estado) condiciones.push({ estado_arco_id: f.estado });
  if (f.tipo) condiciones.push({ soli_tipo: f.tipo });
  if (f.desde || f.hasta) {
    condiciones.push({ fecha_hora_creacion: { ...(f.desde && { gte: f.desde }), ...(f.hasta && { lte: f.hasta }) } });
  }
  if (f.plazo === "vencida") {
    condiciones.push({ estado_arco_id: { notIn: [...ESTADOS_SIN_PLAZO] }, fecha_hora_limite: { lt: ahora } });
  }
  if (f.plazo === "por_vencer") {
    condiciones.push({ estado_arco_id: { notIn: [...ESTADOS_SIN_PLAZO] }, fecha_hora_limite: { gte: ahora, lte: finVentanaPorVencer(ahora, umbrales) } });
  }
  return condiciones.length > 0 ? { AND: condiciones } : {};
}

// Fecha límite más próxima primero; sin fecha límite, al final.
export const ORDEN_PLAZO = [
  { fecha_hora_limite: { sort: "asc", nulls: "last" } },
  { fecha_hora_creacion: "asc" },
  { solicitud_arco_id: "asc" },
] satisfies Prisma.solicitud_arcoOrderByWithRelationInput[];

// Tramos del orden por plazo: sin esto, las cerradas (con los límites más antiguos) saldrían primero.
export const TRAMOS_PLAZO: readonly (readonly EstadoArco[])[] = [ESTADOS_PENDIENTES, ESTADOS_POR_CERRAR, ["CERRADA"]];

// Qué filas de cada tramo caen en la página, según cuántas filas tiene cada uno.
export function repartirPagina(conteos: readonly number[], skip: number, take: number): { skip: number; take: number }[] {
  let saltar = skip;
  let faltan = take;
  return conteos.map((n) => {
    const desde = Math.min(saltar, n);
    const cuantas = Math.min(faltan, n - desde);
    saltar -= desde;
    faltan -= cuantas;
    return { skip: desde, take: cuantas };
  });
}

// Orden estable: el desempate es la fecha (o el id, si ya se ordena por fecha).
export function ordenPrisma(orden: Orden): Prisma.solicitud_arcoOrderByWithRelationInput[] {
  if (orden === "plazo_asc") return [...ORDEN_PLAZO];
  const dir: "asc" | "desc" = orden.endsWith("_desc") ? "desc" : "asc";
  return orden.startsWith("fecha")
    ? [{ fecha_hora_creacion: dir }, { solicitud_arco_id: "asc" }]
    : [{ estado_arco_id: dir }, { fecha_hora_creacion: "asc" }];
}

export function serializarBusqueda(r: ResultadoBusquedaArco, ahora: Date): RespuestaBusquedaArco {
  return {
    ahora: ahora.toISOString(),
    total: r.total,
    page: r.page,
    pageSize: r.pageSize,
    paginas: r.paginas,
    items: r.items.map((f) => ({
      ...f,
      fecha_hora_creacion: f.fecha_hora_creacion.toISOString(),
      fecha_hora_limite: f.fecha_hora_limite ? f.fecha_hora_limite.toISOString() : null,
    })),
  };
}

// Filtros de la UI → cuerpo JSON. Solo viajan los campos con valor; la página va como número.
export function aCuerpoBusqueda(f: FiltrosBandeja): Record<string, string | number> {
  const cuerpo: Record<string, string | number> = { orden: f.orden, page: f.page };
  for (const clave of ["q", "estado", "tipo", "plazo", "desde", "hasta"] as const) {
    const valor = f[clave].trim();
    if (valor !== "") cuerpo[clave] = valor;
  }
  return cuerpo;
}

// Filtros ya validados → filtros de la UI (para pintar el formulario con lo que realmente se aplica).
export function aFiltrosBandeja(f: FiltrosArco): FiltrosBandeja {
  return {
    q: f.q ?? "",
    estado: f.estado ?? "",
    tipo: f.tipo ?? "",
    plazo: f.plazo ?? "",
    desde: f.desde ? claveDiaSantiago(f.desde) : "",
    hasta: f.hasta ? claveDiaSantiago(f.hasta) : "",
    orden: f.orden,
    page: f.page,
  };
}
