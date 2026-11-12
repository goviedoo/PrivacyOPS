import { Prisma, type EstadoRegistro, type PrismaClient } from "@prisma/client";
import { registrarAuditoria } from "./audit";
import { ErrorDominio } from "./errors";
import { estadoAlEditar, transicionar } from "./state-machine";
import { BASE_INFO, BASES, CAMPOS_SUBTABLA, SUBTABLA_DE_BASE, sugerirBase, validarLicitud, type Base, type Subtabla } from "./licitud-reglas";
import { VIGENCIA_MESES_DEFAULT, completitud, estadoRevision, type EstadoRevision } from "./vigencia";
import { parseFecha, validarRat, type DestinoValidacion } from "./validation";

type Db = PrismaClient;
type Tx = Prisma.TransactionClient;
type Datos = Record<string, unknown>;

// Campos persistidos editables por el usuario (SPEC §2.2 sin ▸auto, sin estado ni motivos).
// Lista blanca: evita asignación masiva de estado, id o auditoría desde el body.
// La base de licitud NO está aquí: la asigna la sugerencia o confirmarBase (logica-sugerencia-base-licitud.md §1).
const CAMPOS_RAT = [
  "proceso", "subproceso", "actividad", "descripcion", "areaPropietaria", "responsableFila",
  "finalidadId", "finalidadEspecifica", "fundamentoLicitud", "evidenciaLicitud",
  "estadoInfoLicitud", "categoriaTitularId", "categoriaDatoMaxId", "categoriasDatosDetalle", "origenDatos",
  "mecanismoObtencion", "operaciones", "sistemas", "decisionesAutomatizadas", "granEscala", "usaIA",
  "intervienenTerceros", "transferenciaInternacional", "encargadosDetalle", "paisesDestino",
  "mecanismoTransferencia", "plazoConservacionConfirmado", "fundamentoPlazo", "medidasSeguridad",
  "evidenciaSeguridad", "medioInformacion", "referenciaAviso", "canalDerechos", "referenciaEipd",
  "fechaUltimaRevision", "validadoPorCargo", "observaciones", "estadoActividad",
] as const;

// Columnas NOT NULL con default: un null del cliente se ignora en vez de romper Prisma (500).
const NO_NULOS = new Set([
  "estadoActividad", "estadoInfoLicitud", "decisionesAutomatizadas", "granEscala", "usaIA",
  "intervienenTerceros", "transferenciaInternacional",
]);

function normalizar(datos: Datos): Datos {
  const out: Datos = {};
  for (const k of CAMPOS_RAT) {
    if (datos[k] === undefined) continue;
    let v = datos[k];
    if (v === null && NO_NULOS.has(k)) continue;
    if (typeof v === "string") v = v.trim() || null;
    if (k === "fechaUltimaRevision" && v !== null) v = parseFecha(v) ?? v; // inválida: se queda como string para que validar la rechace
    out[k] = v;
  }
  return out;
}

function exigirValido(datos: Datos, destino: DestinoValidacion) {
  const errores = validarRat(datos, destino);
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
}

// Un id de catálogo debe existir: sin esto la FK rompe con 500 en vez de 422.
async function exigirCatalogos(db: Db, datos: Datos) {
  const checks = [
    ["finalidadId", () => db.catalogoFinalidad.findUnique({ where: { id: datos.finalidadId as number } })],
    ["categoriaTitularId", () => db.catalogoCategoriaTitular.findUnique({ where: { id: datos.categoriaTitularId as number } })],
    ["categoriaDatoMaxId", () => db.catalogoCategoriaDato.findUnique({ where: { id: datos.categoriaDatoMaxId as number } })],
  ] as const;
  const errores: Record<string, string> = {};
  for (const [campo, buscar] of checks) {
    if (datos[campo] != null && !(await buscar())) errores[campo] = "Selecciona una opción válida";
  }
  if (Object.keys(errores).length) throw new ErrorDominio("VALIDACION", "Datos no válidos", errores);
}

async function vigenciaMeses(db: Db): Promise<number> {
  const regla = await db.regla.findUnique({ where: { clave: "rat.vigencia_meses" } });
  return regla?.valor ?? VIGENCIA_MESES_DEFAULT;
}

function conDerivados<T extends Datos>(rat: T, hoy: Date, meses: number) {
  return {
    ...rat,
    estadoRevision: estadoRevision(rat.fechaUltimaRevision, hoy, meses),
    completitud: completitud(rat),
  };
}

// ---- Base de licitud ----

// Candidatos según K (finalidad), R (titular) y S (dato más sensible). Vacío si falta alguna entrada.
async function candidatosPara(db: Db | Tx, ids: { finalidadId?: unknown; categoriaTitularId?: unknown; categoriaDatoMaxId?: unknown }): Promise<Base[]> {
  if (ids.finalidadId == null || ids.categoriaTitularId == null || ids.categoriaDatoMaxId == null) return [];
  const [f, t, d] = await Promise.all([
    db.catalogoFinalidad.findUnique({ where: { id: ids.finalidadId as number }, include: { bases: { orderBy: { orden: "asc" } } } }),
    db.catalogoCategoriaTitular.findUnique({ where: { id: ids.categoriaTitularId as number } }),
    db.catalogoCategoriaDato.findUnique({ where: { id: ids.categoriaDatoMaxId as number } }),
  ]);
  if (!f || !t || !d) return [];
  return sugerirBase({
    finalidad: { nombre: f.nombre, admiteExcepcionSensible: f.admiteExcepcionSensible, bases: f.bases.map((b) => b.base as Base) },
    titular: { vulnerable: t.vulnerable },
    categoriaDato: { tipo: d.tipo },
  });
}

// Subtablas: el delegado de Prisma varía por base; todas comparten ratId como clave.
type DelegadoSubtabla = {
  findUnique: (a: { where: { ratId: string } }) => Promise<unknown>;
  upsert: (a: { where: { ratId: string }; create: Datos; update: Datos }) => Promise<unknown>;
  deleteMany: (a: { where: { ratId: string } }) => Promise<unknown>;
};
const TODAS_LAS_SUBTABLAS: Subtabla[] = [
  "licitudConsentimiento", "licitudInteresLegitimo", "licitudContrato",
  "licitudFuenteLegal", "licitudExcepcionSensible", "licitudNna",
];
function delegado(db: Db | Tx, s: Subtabla): DelegadoSubtabla {
  return (db as unknown as Record<Subtabla, DelegadoSubtabla>)[s];
}

// Solo los campos que pide la subtabla de la base; fechas como Date; booleanos siempre definidos.
function datosSubtabla(base: Base, licitud: Datos): Datos {
  const sub = SUBTABLA_DE_BASE[base] as Subtabla;
  const { requeridos, opcionales } = CAMPOS_SUBTABLA[sub];
  const out: Datos = {};
  for (const c of [...requeridos, ...opcionales]) {
    let v = licitud[c];
    if (typeof v === "string") v = v.trim() || null;
    if (c.startsWith("fecha") && typeof v === "string") v = parseFecha(v);
    out[c] = v ?? null;
  }
  if (sub === "licitudContrato") out.esPrecontractual = licitud.esPrecontractual === true;
  if (sub === "licitudFuenteLegal") out.tipoFuente = BASE_INFO[base].etiqueta.slice(0, 60);
  return out;
}

async function borrarSubtablasSalvo(tx: Tx, ratId: string, conservar: Subtabla | null) {
  for (const s of TODAS_LAS_SUBTABLAS) {
    if (s !== conservar) await delegado(tx, s).deleteMany({ where: { ratId } });
  }
}

// Los triggers de la BD (src/lib/db-triggers.ts) rechazan con SIGNAL: se traduce a error de dominio.
function traducirErrorBase(e: unknown): never {
  const msg = e instanceof Error ? e.message : "";
  if (/Base pendiente|usuario y fecha|\(R2\)/.test(msg)) {
    const texto = msg.match(/(Base pendiente[^\n"]*|Base revisada[^\n"]*|La subtabla[^\n"]*)/)?.[1] ?? "La base no cumple las reglas de la BD";
    throw new ErrorDominio("VALIDACION", texto, { baseLicitudConfirmada: texto });
  }
  throw e;
}

// ---- RAT ----

// shortcut: id = máximo numérico + 1; colisiones concurrentes se reintentan (3 intentos), cuando haya carga real usar secuencia dedicada.
async function siguienteId(tx: Tx): Promise<string> {
  const [{ max }] = await tx.$queryRaw<{ max: bigint | number | null }[]>`
    SELECT MAX(CAST(SUBSTRING(id, 5) AS UNSIGNED)) AS max FROM Rat`;
  return `RAT-${String(Number(max ?? 0) + 1).padStart(3, "0")}`;
}

export async function crearRat(db: Db, datos: Datos, usuarioId: number) {
  const data = normalizar(datos);
  exigirValido(data, "BORRADOR");
  await exigirCatalogos(db, data);
  const sugerida = (await candidatosPara(db, data))[0] ?? null;
  for (let intento = 1; ; intento++) {
    try {
      return await db.$transaction(async (tx) => {
        const id = await siguienteId(tx);
        const rat = await tx.rat.create({
          data: { ...data, id, estadoRegistro: "BORRADOR", baseLicitudConfirmada: sugerida, estadoBaseLicitud: "SUGERIDO" } as Prisma.RatUncheckedCreateInput,
        });
        await registrarAuditoria(tx, { usuarioId, accion: "CREAR", entidad: "Rat", entidadId: id, estadoNuevo: "BORRADOR" });
        return rat;
      });
    } catch (e) {
      if (intento < 3 && e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") continue;
      throw e;
    }
  }
}

// Edita; APROBADO pasa a EN_REVISION (queda CambioEstado + AuditLog). Valida contra el estado resultante.
// Si la base está SUGERIDA, se recalcula con K, R, S nuevos; si está REVISADA, no se toca (aviso en obtenerRat).
export async function actualizarRat(db: Db, id: string, datos: Datos, usuarioId: number) {
  const actual = await db.rat.findUnique({ where: { id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estadoRegistro);
  const cambios = normalizar(datos);
  const merged: Datos = { ...actual, ...cambios };
  if (actual.estadoBaseLicitud === "SUGERIDO") {
    cambios.baseLicitudConfirmada = (await candidatosPara(db, merged))[0] ?? null;
    merged.baseLicitudConfirmada = cambios.baseLicitudConfirmada;
  }
  exigirValido(merged, destino);
  await exigirCatalogos(db, merged);

  return db.$transaction(async (tx) => {
    // updateMany con el estado leído como condición: si cambió entre medio, no pisa.
    const r = await tx.rat.updateMany({
      where: { id, estadoRegistro: actual.estadoRegistro },
      data: { ...cambios, estadoRegistro: destino } as Prisma.RatUncheckedUpdateManyInput,
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    if (destino !== actual.estadoRegistro) {
      await tx.cambioEstado.create({ data: { ratId: id, de: actual.estadoRegistro, a: destino, usuarioId } });
    }
    await registrarAuditoria(tx, {
      usuarioId,
      accion: "EDITAR",
      entidad: "Rat",
      entidadId: id,
      detalle: { campos: Object.keys(cambios) },
      estadoAnterior: actual.estadoRegistro,
      estadoNuevo: destino,
    });
    return tx.rat.findUniqueOrThrow({ where: { id } });
  });
}

export async function cambiarEstado(
  db: Db,
  id: string,
  { a, motivo }: { a: EstadoRegistro; motivo?: string | null },
  usuarioId: number,
) {
  const actual = await db.rat.findUnique({ where: { id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const t = transicionar(actual.estadoRegistro, a, motivo);
  if (a === "EN_REVISION" || a === "APROBADO") exigirValido(actual, a);
  if (a === "APROBADO" && actual.estadoBaseLicitud !== "REVISADO") {
    throw new ErrorDominio("VALIDACION", "Confirma la base de licitud antes de aprobar", {
      baseLicitudConfirmada: "Confirma la base de licitud antes de aprobar",
    });
  }

  const extra: Datos = {};
  if (a === "DESACTIVADO") Object.assign(extra, { motivoDesactivacion: t.motivo, desactivadoAt: new Date(), desactivadoPorId: usuarioId });
  if (a === "BORRADOR") extra.motivoRetornoBorrador = t.motivo;

  return db.$transaction(async (tx) => {
    const r = await tx.rat.updateMany({
      where: { id, estadoRegistro: actual.estadoRegistro },
      data: { estadoRegistro: a, ...extra } as Prisma.RatUncheckedUpdateManyInput,
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    await tx.cambioEstado.create({ data: { ratId: id, de: t.de, a: t.a, motivo: t.motivo, usuarioId } });
    await registrarAuditoria(tx, {
      usuarioId,
      accion: "CAMBIAR_ESTADO",
      entidad: "Rat",
      entidadId: id,
      detalle: { motivo: t.motivo },
      estadoAnterior: t.de,
      estadoNuevo: t.a,
    });
    return tx.rat.findUniqueOrThrow({ where: { id } });
  });
}

// Confirma una base de entre las sugeridas y guarda la prueba que exige (subtabla correspondiente).
// Un RAT APROBADO vuelve a EN_REVISION, igual que al editar.
export async function confirmarBase(db: Db, id: string, { base, licitud }: { base: unknown; licitud: Datos }, usuarioId: number) {
  const actual = await db.rat.findUnique({ where: { id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estadoRegistro);

  const error = (msg: string) => new ErrorDominio("VALIDACION", msg, { baseLicitudConfirmada: msg });
  if (typeof base !== "string" || !(BASES as readonly string[]).includes(base)) throw error("Base no válida");
  const b = base as Base;
  if (BASE_INFO[b].pendiente) throw error("Base pendiente: no se puede confirmar");
  const candidatos = await candidatosPara(db, actual);
  if (!candidatos.includes(b)) throw error("La base no corresponde a la finalidad y al titular de este RAT");
  const erroresLicitud = validarLicitud(b, licitud);
  if (Object.keys(erroresLicitud).length) throw new ErrorDominio("VALIDACION", "Datos de licitud incompletos", erroresLicitud);

  const usuario = await db.usuario.findUnique({ where: { id: usuarioId }, select: { nombre: true } });
  const sub = SUBTABLA_DE_BASE[b] as Subtabla;
  const datos = datosSubtabla(b, licitud);

  try {
    return await db.$transaction(async (tx) => {
      // Primero la subtabla: el trigger de Rat exige que ya exista la de la base revisada (R2).
      await borrarSubtablasSalvo(tx, id, sub);
      await delegado(tx, sub).upsert({ where: { ratId: id }, create: { ratId: id, ...datos }, update: datos });
      const r = await tx.rat.updateMany({
        where: { id, estadoRegistro: actual.estadoRegistro },
        data: {
          baseLicitudConfirmada: b,
          estadoBaseLicitud: "REVISADO",
          baseRevisadaPor: usuario?.nombre ?? `Usuario ${usuarioId}`,
          baseRevisadaAt: new Date(),
          estadoRegistro: destino,
        },
      });
      if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
      if (destino !== actual.estadoRegistro) {
        await tx.cambioEstado.create({ data: { ratId: id, de: actual.estadoRegistro, a: destino, usuarioId } });
      }
      await registrarAuditoria(tx, {
        usuarioId,
        accion: "CONFIRMAR_BASE",
        entidad: "Rat",
        entidadId: id,
        detalle: { base: b, sugerida: candidatos[0] },
        estadoAnterior: actual.estadoRegistro,
        estadoNuevo: destino,
      });
      return tx.rat.findUniqueOrThrow({ where: { id } });
    });
  } catch (e) {
    return traducirErrorBase(e);
  }
}

// Vuelve la base a SUGERIDO: borra la subtabla de prueba y recalcula la sugerencia.
export async function reabrirBase(db: Db, id: string, usuarioId: number) {
  const actual = await db.rat.findUnique({ where: { id } });
  if (!actual) throw new ErrorDominio("NO_ENCONTRADO", "RAT no existe");
  const destino = estadoAlEditar(actual.estadoRegistro);
  if (actual.estadoBaseLicitud !== "REVISADO") return actual;
  const sugerida = (await candidatosPara(db, actual))[0] ?? null;

  return db.$transaction(async (tx) => {
    await borrarSubtablasSalvo(tx, id, null);
    const r = await tx.rat.updateMany({
      where: { id, estadoRegistro: actual.estadoRegistro },
      data: {
        estadoBaseLicitud: "SUGERIDO",
        baseRevisadaPor: null,
        baseRevisadaAt: null,
        baseLicitudConfirmada: sugerida,
        estadoRegistro: destino,
      },
    });
    if (r.count !== 1) throw new ErrorDominio("CONFLICTO", "El RAT cambió mientras se guardaba");
    if (destino !== actual.estadoRegistro) {
      await tx.cambioEstado.create({ data: { ratId: id, de: actual.estadoRegistro, a: destino, usuarioId } });
    }
    await registrarAuditoria(tx, {
      usuarioId,
      accion: "REABRIR_BASE",
      entidad: "Rat",
      entidadId: id,
      detalle: { sugerida },
      estadoAnterior: actual.estadoRegistro,
      estadoNuevo: destino,
    });
    return tx.rat.findUniqueOrThrow({ where: { id } });
  });
}

// shortcut: filtra estadoRevision en memoria y sin paginación, cuando haya volumen pasar a filtro SQL y paginar.
export async function listarRat(
  db: Db,
  filtro: { estadoRegistro?: EstadoRegistro; estadoRevision?: EstadoRevision } = {},
) {
  const rows = await db.rat.findMany({
    where: { estadoRegistro: filtro.estadoRegistro },
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
  });
  const meses = await vigenciaMeses(db);
  const hoy = new Date();
  return rows
    .map((r) => conDerivados(r, hoy, meses))
    .filter((r) => !filtro.estadoRevision || r.estadoRevision === filtro.estadoRevision);
}

export async function obtenerRat(db: Db, id: string) {
  const rat = await db.rat.findUnique({ where: { id } });
  if (!rat) return null;
  const candidatos = await candidatosPara(db, rat);
  const sub = rat.baseLicitudConfirmada ? (SUBTABLA_DE_BASE[rat.baseLicitudConfirmada as Base] as Subtabla | null) : null;
  return {
    ...conDerivados(rat, new Date(), await vigenciaMeses(db)),
    sugerenciaBase: {
      candidatos,
      // REVISADA y la sugerencia actual ya no coincide: se avisa, no se cambia la base (§1 regla 1).
      cambio: rat.estadoBaseLicitud === "REVISADO" && candidatos.length > 0 && candidatos[0] !== rat.baseLicitudConfirmada,
    },
    licitud: sub ? await delegado(db, sub).findUnique({ where: { ratId: id } }) : null,
  };
}
