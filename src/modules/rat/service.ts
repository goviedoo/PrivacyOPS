import { Prisma, type PrismaClient } from "@prisma/client";
import { registrarAuditoria } from "./audit";
import { ESTADO, type EstadoRegistro } from "./dominios";
import { ErrorDominio } from "./errors";
import { estadoAlEditar, transicionar } from "./state-machine";
import { BASE_INFO, BASES, CAMPOS_SUBTABLA, SUBTABLA_DE_BASE, sugerirBase, validarLicitud, type Base, type Subtabla } from "./licitud-reglas";
import { VIGENCIA_MESES, completitud, estadoRevision, type EstadoRevision } from "./vigencia";
import { parseFecha, validarRat, erroresTipoLongitud, type DestinoValidacion } from "./validation";
import { LONGITUD_AREA, LONGITUD_BASE_REVISADA_POR, LONGITUD_SUBTABLA } from "./longitudes";
import { umbralesRat } from "../../lib/alertas-config";
import { paginarRat, filtrarRat, nivelRiesgoDe, ordenarRat, type FilaRat } from "./bandeja";
import type { FiltrosRat } from "./filtros";
import { estadoVencimiento, vencimientoRat } from "./vencimiento";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
type Datos = Record<string, unknown>;

// Campos editables por el usuario (lista blanca: evita asignación masiva de estado, id o auditoría).
// "area_propietaria" es texto: se resuelve a area_propietaria_id. La base de licitud NO está aquí:
// la asigna la sugerencia o confirmarBase (logica-sugerencia-base-licitud.md §1).
const CAMPOS_RAT = [
  "proceso", "subproceso", "actividad_tratamiento", "descripcion", "area_propietaria", "responsable_interno",
  "cat_finalidad_id", "finalidad_especifica", "fundamento_licitud", "evidencia_licitud", "estado_info_licitud",
  "cat_categoria_titular_id", "categoria_dato_max_id", "categorias_datos_detalle", "origen_datos",
  "mecanismo_obtencion", "operaciones", "sistemas", "decisiones_automatizadas", "gran_escala", "usa_ia",
  "intervienen_terceros", "encargados_destinatarios", "transferencia_internacional", "paises_destino",
  "mecanismo_transferencia", "plazo_conservacion", "fundamento_plazo_eliminacion", "medidas_seguridad",
  "evidencia_seguridad", "medio_informacion", "referencia_aviso", "canal_derechos", "referencia_eipd",
  "fecha_ultima_revision", "validado_por_cargo", "observaciones", "estado_actividad",
] as const;

// Columnas con default en la BD: un null del cliente se ignora en vez de romper el UPDATE.
const NO_NULOS = new Set([
  "estado_actividad", "estado_info_licitud", "decisiones_automatizadas", "gran_escala", "usa_ia",
  "intervienen_terceros", "transferencia_internacional",
]);

function normalizar(datos: Datos): Datos {
  const out: Datos = {};
  for (const k of CAMPOS_RAT) {
    if (datos[k] === undefined) continue;
    let v = datos[k];
    if (v === null && NO_NULOS.has(k)) continue;
    if (typeof v === "string") v = v.trim() || null;
    if (k === "fecha_ultima_revision" && v !== null) v = parseFecha(v) ?? v; // inválida: se queda como string para que validar la rechace
    out[k] = v;
  }
  return out;
}

function exigirValido(datos: Datos, destino: DestinoValidacion) {
  const errores = validarRat(datos, destino);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
}

// Un código de catálogo debe existir: sin esto la FK rompe con 500 en vez de 422.
async function exigirCatalogos(db: Db, datos: Datos) {
  const checks = [
    ["cat_finalidad_id", () => db.cat_finalidad.findUnique({ where: { cat_finalidad_id: datos.cat_finalidad_id as string } })],
    ["cat_categoria_titular_id", () => db.cat_categoria_titular.findUnique({ where: { cat_categoria_titular_id: datos.cat_categoria_titular_id as string } })],
    ["categoria_dato_max_id", () => db.cat_categoria_dato.findUnique({ where: { cat_categoria_dato_id: datos.categoria_dato_max_id as string } })],
  ] as const;
  const errores: Record<string, string> = {};
  for (const [campo, buscar] of checks) {
    if (datos[campo] != null && !(await buscar())) errores[campo] = "Selecciona una opción válida";
  }
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
}

// Área propietaria: el texto se busca por nombre; si no existe, se crea. Devuelve area_prop_id.
async function resolverArea(tx: Tx, nombre: unknown): Promise<string> {
  const n = typeof nombre === "string" ? nombre.trim() : "";
  if (!n) throw new ErrorDominio("VALIDACION", "Datos no válidos", { area_propietaria: "Obligatorio" });
  if (n.length > LONGITUD_AREA) {
    throw new ErrorDominio("VALIDACION", "Datos no válidos", { area_propietaria: `Máximo ${LONGITUD_AREA} caracteres` });
  }
  const existente = await tx.area_propietaria.findUnique({ where: { nombre: n } });
  if (existente) return existente.area_prop_id;
  const creada = await tx.area_propietaria.create({
    data: { area_prop_id: `AREA-${crypto.randomUUID().slice(0, 8)}`, nombre: n },
  });
  return creada.area_prop_id;
}

async function nombreArea(db: Db, areaId: string): Promise<string | null> {
  return (await db.area_propietaria.findUnique({ where: { area_prop_id: areaId } }))?.nombre ?? null;
}

async function vigenciaMeses(): Promise<number> {
  return VIGENCIA_MESES;
}

function conDerivados<T extends Datos>(rat: T, hoy: Date, meses: number) {
  return {
    ...rat,
    estadoRevision: estadoRevision(rat.fecha_ultima_revision, hoy, meses),
    completitud: completitud(rat),
  };
}

// ---- Base de licitud ----

// Candidatos según la finalidad (cat_finalidad_base), el titular y la categoría de dato más sensible.
async function candidatosPara(
  db: Db | Tx,
  ids: { cat_finalidad_id?: unknown; cat_categoria_titular_id?: unknown; categoria_dato_max_id?: unknown },
): Promise<Base[]> {
  if (ids.cat_finalidad_id == null || ids.cat_categoria_titular_id == null || ids.categoria_dato_max_id == null) return [];
  const [f, t, d] = await Promise.all([
    db.cat_finalidad.findUnique({
      where: { cat_finalidad_id: ids.cat_finalidad_id as string },
      include: { cat_finalidad_base: { orderBy: { orden: "asc" } } },
    }),
    db.cat_categoria_titular.findUnique({ where: { cat_categoria_titular_id: ids.cat_categoria_titular_id as string } }),
    db.cat_categoria_dato.findUnique({ where: { cat_categoria_dato_id: ids.categoria_dato_max_id as string } }),
  ]);
  if (!f || !t || !d) return [];
  return sugerirBase({
    finalidad: {
      nombre: f.nombre,
      admiteExcepcionSensible: f.admite_excepcion_sensible,
      bases: f.cat_finalidad_base.map((b) => b.cat_base_licitud_id as Base),
    },
    titular: { vulnerable: t.es_vulnerable },
    categoriaDato: { tipo: d.tipo },
  });
}

// Subtablas: el delegado de Prisma varía por base; todas comparten tratamiento_id como clave.
type DelegadoSubtabla = {
  findUnique: (a: { where: { tratamiento_id: string } }) => Promise<unknown>;
  upsert: (a: { where: { tratamiento_id: string }; create: Datos; update: Datos }) => Promise<unknown>;
  deleteMany: (a: { where: { tratamiento_id: string } }) => Promise<unknown>;
};
const TODAS_LAS_SUBTABLAS: Subtabla[] = [
  "licitud_consentimiento", "licitud_interes_legitimo", "licitud_contrato",
  "licitud_fuente_legal", "licitud_excepcion_sensible", "licitud_nna",
];
function delegado(db: Db | Tx, s: Subtabla): DelegadoSubtabla {
  return (db as unknown as Record<Subtabla, DelegadoSubtabla>)[s];
}

// Solo los campos que pide la subtabla de la base; fechas como Date; booleanos siempre definidos.
function datosSubtabla(base: Base, licitud: Datos): Datos {
  const sub = SUBTABLA_DE_BASE[base] as Subtabla;
  const { requeridos, opcionales } = CAMPOS_SUBTABLA[sub];
  // Tipo y longitud antes de tocar la BD: un no-texto o un texto largo daría 500 en vez de 422.
  const errores = erroresTipoLongitud(licitud, LONGITUD_SUBTABLA[sub]);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos de licitud no válidos", errores);
  const out: Datos = {};
  for (const c of [...requeridos, ...opcionales]) {
    let v = licitud[c];
    if (typeof v === "string") v = v.trim() || null;
    if (c.startsWith("fecha") && typeof v === "string") v = parseFecha(v);
    out[c] = v ?? null;
  }
  if (sub === "licitud_contrato") out.es_precontractual = licitud.es_precontractual === true;
  if (sub === "licitud_fuente_legal") out.tipo_fuente = BASE_INFO[base].etiqueta.slice(0, 60);
  return out;
}

async function borrarSubtablasSalvo(tx: Tx, tratamientoId: string, conservar: Subtabla | null) {
  for (const s of TODAS_LAS_SUBTABLAS) {
    if (s !== conservar) await delegado(tx, s).deleteMany({ where: { tratamiento_id: tratamientoId } });
  }
}

// Los triggers de la BD (src/lib/db-triggers.ts) rechazan con SIGNAL: se traduce a error de dominio.
function traducirErrorBase(e: unknown): never {
  const msg = e instanceof Error ? e.message : "";
  if (/Base pendiente|usuario y fecha|\(R2\)/.test(msg)) {
    const texto = msg.match(/(Base pendiente[^\n"]*|Base revisada[^\n"]*|La subtabla[^\n"]*)/)?.[1] ?? "La base no cumple las reglas de la BD";
    throw new ErrorDominio("VALIDACION", texto, { cat_base_licitud_id: texto });
  }
  throw e;
}

// ---- RAT ----

// id = máximo numérico + 1; colisiones concurrentes se reintentan (3 intentos).
// shortcut: cuando haya carga real, usar una secuencia dedicada.
async function siguienteId(tx: Tx): Promise<string> {
  const [{ max }] = await tx.$queryRaw<{ max: bigint | number | null }[]>`
    SELECT MAX(CAST(SUBSTRING(tratamiento_id, 5) AS UNSIGNED)) AS max FROM tratamiento`;
  return `RAT-${String(Number(max ?? 0) + 1).padStart(3, "0")}`;
}

// Tras normalizar, "area_propietaria" (texto) se cambia por area_propietaria_id (FK).
async function columnasDe(tx: Tx, datos: Datos): Promise<Datos> {
  const { area_propietaria, ...resto } = datos;
  if (area_propietaria === undefined) return resto;
  return { ...resto, area_propietaria_id: await resolverArea(tx, area_propietaria) };
}

export async function crearRat(db: Db, datos: Datos, usuarioId: string) {
  const data = normalizar(datos);
  exigirValido(data, ESTADO.BORRADOR);
  await exigirCatalogos(db, data);
  const sugerida = (await candidatosPara(db, data))[0] ?? null;
  if (!sugerida) {
    throw new ErrorDominio("VALIDACION", "La finalidad no tiene base sugerida", {
      cat_base_licitud_id: "La finalidad no tiene base sugerida",
    });
  }
  for (let intento = 1; ; intento++) {
    try {
      return await db.$transaction(async (tx) => {
        const id = await siguienteId(tx);
        const rat = await tx.tratamiento.create({
          data: {
            ...(await columnasDe(tx, data)),
            tratamiento_id: id,
            estado_registro: ESTADO.BORRADOR,
            cat_base_licitud_id: sugerida,
            estado_base_licitud: "sugerido",
            creado_por: usuarioId,
          } as Prisma.tratamientoUncheckedCreateInput,
        });
        await registrarAuditoria(tx, { usuarioId, accion: `CREAR ${id} (${ESTADO.BORRADOR})` });
        return rat;
      });
    } catch (e) {
      if (intento < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

// Edita; Validado pasa a En revisión (queda la auditoría). Valida contra el estado resultante.
// Si la base está SUGERIDA, se recalcula con finalidad, titular y dato nuevos; si está REVISADA, no se toca (aviso en obtenerRat).
export async function actualizarRat(db: Db, id: string, datos: Datos, usuarioId: string) {
  const actual = await db.tratamiento.findUnique({ where: { tratamiento_id: id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estado_registro as EstadoRegistro);
  const cambios = normalizar(datos);
  const merged: Datos = {
    ...actual,
    ...cambios,
    // Si el cliente envía area_propietaria (aunque sea null), se valida ese valor; no se sustituye por el actual.
    area_propietaria: "area_propietaria" in cambios ? cambios.area_propietaria : await nombreArea(db, actual.area_propietaria_id),
  };
  if (actual.estado_base_licitud === "sugerido") {
    const sugerida = (await candidatosPara(db, merged))[0] ?? null;
    if (!sugerida) {
      throw new ErrorDominio("VALIDACION", "La finalidad no tiene base sugerida", {
        cat_base_licitud_id: "La finalidad no tiene base sugerida",
      });
    }
    cambios.cat_base_licitud_id = sugerida;
    merged.cat_base_licitud_id = sugerida;
  }
  exigirValido(merged, destino);
  await exigirCatalogos(db, merged);

  return db.$transaction(async (tx) => {
    const columnas = await columnasDe(tx, cambios);
    // updateMany con el estado leído como condición: si cambió entre medio, no pisa.
    const r = await tx.tratamiento.updateMany({
      where: { tratamiento_id: id, estado_registro: actual.estado_registro },
      data: { ...columnas, estado_registro: destino } as Prisma.tratamientoUncheckedUpdateManyInput,
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    const cambioEstado = destino !== actual.estado_registro ? ` (${actual.estado_registro} -> ${destino})` : "";
    await registrarAuditoria(tx, {
      usuarioId,
      accion: `EDITAR ${id}: ${Object.keys(cambios).join(", ")}${cambioEstado}`,
    });
    return tx.tratamiento.findUniqueOrThrow({ where: { tratamiento_id: id } });
  });
}

export async function cambiarEstado(
  db: Db,
  id: string,
  { a, motivo }: { a: string; motivo?: string | null },
  usuarioId: string,
) {
  const actual = await db.tratamiento.findUnique({ where: { tratamiento_id: id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const t = transicionar(actual.estado_registro as EstadoRegistro, a as EstadoRegistro, motivo);
  if (a === ESTADO.EN_REVISION || a === ESTADO.VALIDADO) {
    exigirValido({ ...actual, area_propietaria: await nombreArea(db, actual.area_propietaria_id) }, a as DestinoValidacion);
  }
  if (a === ESTADO.VALIDADO && actual.estado_base_licitud !== "revisado") {
    throw new ErrorDominio("VALIDACION", "Confirma la base de licitud antes de validar", {
      cat_base_licitud_id: "Confirma la base de licitud antes de validar",
    });
  }

  return db.$transaction(async (tx) => {
    const r = await tx.tratamiento.updateMany({
      where: { tratamiento_id: id, estado_registro: actual.estado_registro },
      data: { estado_registro: a },
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    await registrarAuditoria(tx, {
      usuarioId,
      accion: `CAMBIAR_ESTADO ${id}: ${t.de} -> ${t.a}${t.motivo ? ` · motivo: ${t.motivo}` : ""}`,
    });
    return tx.tratamiento.findUniqueOrThrow({ where: { tratamiento_id: id } });
  });
}

// Confirma una base de entre las sugeridas y guarda la prueba que exige (subtabla correspondiente).
// Un RAT Validado vuelve a En revisión, igual que al editar.
export async function confirmarBase(db: Db, id: string, { base, licitud }: { base: unknown; licitud: Datos }, usuarioId: string) {
  const actual = await db.tratamiento.findUnique({ where: { tratamiento_id: id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estado_registro as EstadoRegistro);

  const error = (msg: string) => new ErrorDominio("VALIDACION", msg, { cat_base_licitud_id: msg });
  if (typeof base !== "string" || !(BASES as readonly string[]).includes(base)) throw error("Base no válida");
  const b = base as Base;
  if (BASE_INFO[b].pendiente) throw error("Base pendiente: no se puede confirmar");
  const candidatos = await candidatosPara(db, actual);
  if (!candidatos.includes(b)) throw error("La base no corresponde a la finalidad y al titular de este RAT");
  const erroresLicitud = validarLicitud(b, licitud);
  if (Object.keys(erroresLicitud).length) throw new ErrorDominio("VALIDACION", "Datos de licitud incompletos", erroresLicitud);
  // Antes de la FK de evidencia: un valor de tipo incorrecto no debe llegar a Prisma.
  const datos = datosSubtabla(b, licitud);

  const sub = SUBTABLA_DE_BASE[b] as Subtabla;
  // registro_evidencia_ref es clave foránea: la evidencia debe existir antes.
  if (sub === "licitud_consentimiento") {
    const ref = licitud.registro_evidencia_ref as string;
    if (!(await db.referencia_evidencia.findUnique({ where: { evidencia_id: ref } }))) {
      throw new ErrorDominio("VALIDACION", "Datos de licitud incompletos", {
        registro_evidencia_ref: "No existe una referencia de evidencia con ese id",
      });
    }
  }
  const usuario = await db.usuario_administrador.findUnique({ where: { usuario_id: usuarioId }, select: { correo_electronico: true } });
  // base_revisada_por es VARCHAR(120): si el correo no cabe, se guarda el id de usuario (VARCHAR(30)).
  const correo = usuario?.correo_electronico;
  const revisadaPor = correo && correo.length <= LONGITUD_BASE_REVISADA_POR ? correo : usuarioId;

  try {
    return await db.$transaction(async (tx) => {
      // Primero la subtabla: el trigger del RAT exige que ya exista la de la base revisada (R2).
      await borrarSubtablasSalvo(tx, id, sub);
      await delegado(tx, sub).upsert({ where: { tratamiento_id: id }, create: { tratamiento_id: id, ...datos }, update: datos });
      const r = await tx.tratamiento.updateMany({
        where: { tratamiento_id: id, estado_registro: actual.estado_registro },
        data: {
          cat_base_licitud_id: b,
          estado_base_licitud: "revisado",
          base_revisada_por: revisadaPor,
          base_revisada_at: new Date(),
          estado_registro: destino,
        },
      });
      if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
      await registrarAuditoria(tx, {
        usuarioId,
        accion: `CONFIRMAR_BASE ${id}: ${b} (sugerida: ${candidatos[0]})${destino !== actual.estado_registro ? ` (${actual.estado_registro} -> ${destino})` : ""}`,
      });
      return tx.tratamiento.findUniqueOrThrow({ where: { tratamiento_id: id } });
    });
  } catch (e) {
    return traducirErrorBase(e);
  }
}

// Vuelve la base a sugerido: borra la subtabla de prueba y recalcula la sugerencia.
export async function reabrirBase(db: Db, id: string, usuarioId: string) {
  const actual = await db.tratamiento.findUnique({ where: { tratamiento_id: id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estado_registro as EstadoRegistro);
  if (actual.estado_base_licitud !== "revisado") return actual;
  const sugerida = (await candidatosPara(db, actual))[0] ?? actual.cat_base_licitud_id;

  return db.$transaction(async (tx) => {
    await borrarSubtablasSalvo(tx, id, null);
    const r = await tx.tratamiento.updateMany({
      where: { tratamiento_id: id, estado_registro: actual.estado_registro },
      data: {
        estado_base_licitud: "sugerido",
        base_revisada_por: null,
        base_revisada_at: null,
        cat_base_licitud_id: sugerida,
        estado_registro: destino,
      },
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    await registrarAuditoria(tx, { usuarioId, accion: `REABRIR_BASE ${id}: sugerida ${sugerida}` });
    return tx.tratamiento.findUniqueOrThrow({ where: { tratamiento_id: id } });
  });
}

// shortcut: filtra estadoRevision en memoria y sin paginación; cuando haya volumen, pasar a filtro SQL y paginar.
export async function listarRat(
  db: Db,
  filtro: { estadoRegistro?: string; estadoRevision?: EstadoRevision } = {},
) {
  const rows = await db.tratamiento.findMany({
    where: { estado_registro: filtro.estadoRegistro },
    orderBy: [{ created_at: "asc" }, { tratamiento_id: "asc" }],
  });
  const meses = await vigenciaMeses();
  const hoy = new Date();
  return rows
    .map((r) => conDerivados(r, hoy, meses))
    .filter((r) => !filtro.estadoRevision || r.estadoRevision === filtro.estadoRevision);
}

export async function obtenerRat(db: Db, id: string) {
  const rat = await db.tratamiento.findUnique({ where: { tratamiento_id: id } });
  if (!rat) return null;
  const candidatos = await candidatosPara(db, rat);
  const sub = SUBTABLA_DE_BASE[rat.cat_base_licitud_id as Base] as Subtabla | null;
  return {
    ...conDerivados({ ...rat, area_propietaria: await nombreArea(db, rat.area_propietaria_id) }, new Date(), await vigenciaMeses()),
    sugerenciaBase: {
      candidatos,
      // Revisada y la sugerencia actual ya no coincide: se avisa, no se cambia la base (§1 regla 1).
      cambio: rat.estado_base_licitud === "revisado" && candidatos.length > 0 && candidatos[0] !== rat.cat_base_licitud_id,
    },
    licitud: sub ? await delegado(db, sub).findUnique({ where: { tratamiento_id: id } }) : null,
  };
}

// HU-19 y HU-35: bandeja RAT paginada con filtros, orden y etiquetas derivadas Por vencer / Vencido (HU-20).
// Solo lectura: nada de aquí cambia el estado del RAT ni desactiva registros (HU-20 criterios 4 y 6).
// shortcut: se carga la tabla completa y se filtra, ordena y pagina en memoria (volumen del MVP); con volumen,
// pasar filtros y orden a SQL.
export async function listarBandejaRat(
  db: Db,
  filtros: FiltrosRat,
  pagina: { page: number; pageSize: number },
  { hoy = new Date(), umbrales = umbralesRat(), meses = VIGENCIA_MESES } = {},
) {
  const [rats, evaluaciones] = await Promise.all([
    db.tratamiento.findMany({
      include: { area_propietaria: { select: { nombre: true } }, cat_finalidad: { select: { nombre: true } } },
      orderBy: [{ created_at: "asc" }, { tratamiento_id: "asc" }],
    }),
    // Nivel de riesgo: el asignado en la evaluación más reciente de cada RAT.
    db.registro_evaluacion_riesgo.findMany({
      select: { tratamiento_id: true, nivel_asignado: true },
      orderBy: [{ fecha_hora: "desc" }, { reg_eva_riesgo_id: "desc" }],
    }),
  ]);
  const nivelPorRat = new Map<string, string>();
  for (const e of evaluaciones) if (!nivelPorRat.has(e.tratamiento_id)) nivelPorRat.set(e.tratamiento_id, e.nivel_asignado);

  const filas: FilaRat[] = rats.map((r) => {
    const fechaVencimiento = vencimientoRat({ fechaUltimaRevision: r.fecha_ultima_revision }, meses);
    return {
      tratamiento_id: r.tratamiento_id,
      actividad_tratamiento: r.actividad_tratamiento,
      area_propietaria_id: r.area_propietaria_id,
      area: r.area_propietaria.nombre,
      finalidad: r.cat_finalidad.nombre,
      estado_registro: r.estado_registro,
      nivel_riesgo: nivelRiesgoDe(nivelPorRat.get(r.tratamiento_id)),
      completitud: completitud(r),
      fecha_ultima_revision: r.fecha_ultima_revision,
      created_at: r.created_at,
      vencimiento: estadoVencimiento(fechaVencimiento, hoy, umbrales),
      fecha_vencimiento: fechaVencimiento,
    };
  });
  return paginarRat(ordenarRat(filtrarRat(filas, filtros), filtros.orden, filtros.dir), pagina.page, pagina.pageSize);
}

// Catálogos para los selectores de la bandeja (área propietaria).
export async function areasParaFiltro(db: Db) {
  return db.area_propietaria.findMany({ select: { area_prop_id: true, nombre: true }, orderBy: { nombre: "asc" } });
}
