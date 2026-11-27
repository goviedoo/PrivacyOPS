import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { leerPaginacion } from "@/lib/paginacion";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { ENTIDAD_POR_MODULO, ENTIDADES_AUDITADAS, type Modulo } from "@/modules/usuarios/matriz";
import { listarUsuarios } from "@/modules/usuarios/servicio";
import { listarAuditoria } from "@/modules/auditoria/consulta";
import { leerFiltrosAuditoria, queryAuditoria } from "@/modules/auditoria/filtros";
import { describirAccion, type AccionLegible } from "@/modules/auditoria/etiquetas";
import { leerCambios } from "@/modules/auditoria/cambios";
import { nombresCatalogosRat } from "@/modules/rat/catalogos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { fechaHora } from "../_components/fecha";
import { claveDiaSantiago, inicioDiaSantiago } from "@/lib/fecha";
import { CabeceraSeccion } from "../_components/cabecera-seccion";
import { Icono } from "../../_components/iconos";
import { NOMBRE_MODULO } from "../_components/etiquetas";
import { AccionLog, ResultadoLog } from "../_components/insignias";
import { plural } from "../_components/texto";
import { enUrlParams } from "../_components/params";
import { CAMPOS_RAT } from "../rat/_components/pasos-rat";
import { DetalleCambios } from "../_components/detalle-cambios";
import { FilaAuditoria } from "./_components/fila-auditoria";

// Entidad guardada en auditoria.entidad → nombre del módulo que la escribe (matriz). "usuario" se muestra como "Cuentas y roles".
const ETIQUETA_ENTIDAD: Record<string, string> = Object.fromEntries(
  (ENTIDADES_AUDITADAS as readonly Modulo[]).map((m) => [ENTIDAD_POR_MODULO[m], NOMBRE_MODULO[m]]),
);

// Módulo de cada entidad auditada: etiqueta de color y ficha a la que lleva el ID. "riesgos" no tiene ficha propia.
type ModuloLog = { etiqueta: string; tono?: string; ruta?: string };
const MODULO_ENTIDAD: Record<string, ModuloLog> = {
  usuario: { etiqueta: "Cuentas", tono: "cuentas", ruta: "/panel/usuarios" },
  rat: { etiqueta: "RAT", tono: "rat", ruta: "/panel/rat" },
  arco: { etiqueta: "ARCO+", tono: "arco", ruta: "/panel/arco" },
  incidentes: { etiqueta: "Incidentes", tono: "incidentes", ruta: "/panel/incidentes" },
  riesgos: { etiqueta: "Riesgos", tono: "riesgos" },
};

// Módulo de una fila: etiqueta de color si es conocido; si no, el nombre del módulo (o la entidad tal cual) sin tono.
function moduloDe(entidad: string | null): ModuloLog | null {
  if (!entidad) return null;
  return MODULO_ENTIDAD[entidad] ?? { etiqueta: ETIQUETA_ENTIDAD[entidad] ?? entidad };
}

const NUMERO = new Intl.NumberFormat("es-CL");

// Auditoría muestra 10 filas por página (cada fila puede ser alta); la URL puede pedir otro tamaño con pageSize.
const PAGE_SIZE_AUDITORIA = 10;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-34 y HU-35: registro inmutable de operaciones críticas, solo lectura. Requiere auditoría · consultar.
// Los filtros viven en la URL, pero solo como ID de usuario (nunca correo) y sin otros datos personales.
export default async function Auditoria({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "auditoria", "consultar"))) return <AccesoDenegado />;

  const sp = enUrlParams(await searchParams);
  const filtros = leerFiltrosAuditoria(sp);
  const { page, pageSize } = leerPaginacion(sp, { defecto: PAGE_SIZE_AUDITORIA });

  // El selector de usuarios muestra cuentas: solo si el rol puede consultarlas (HU-05). Si no, filtro por ID.
  const puedeCuentas = puede(sesion.rol, "cuentas", "consultar");
  const hayFiltros = Boolean(filtros.usuario_id || filtros.modulo || filtros.accion || filtros.desde || filtros.hasta);
  const consulta = {
    desde: filtros.desde,
    hasta: filtros.hasta,
    usuario_id: filtros.usuario_id,
    modulo: filtros.modulo,
    accion: filtros.accion,
    orden: filtros.orden,
    pageSize,
    rol: sesion.rol, // sin "cuentas · consultar", las filas de cuentas llegan sin valores
  };
  // Cifras de la cabecera, sobre todo el registro: sin filtros, "Registros" es el total de la propia consulta.
  // "Hoy" es el día de Santiago.
  const inicioHoy = inicioDiaSantiago(claveDiaSantiago(new Date()))!;
  const [primera, usuarios, totalSinFiltros, deHoy, conFallo] = await Promise.all([
    listarAuditoria(prisma, { ...consulta, page }),
    puedeCuentas ? listarUsuarios(prisma, {}) : [],
    hayFiltros ? prisma.auditoria.count() : null,
    prisma.auditoria.count({ where: { fecha_hora: { gte: inicioHoy } } }),
    prisma.auditoria.count({ where: { resultado: { not: "EXITO" } } }),
  ]);
  // Página fuera de rango (p. ej. la URL apunta más allá del final): se muestra la última página con datos.
  const auditoria = primera.items.length === 0 && primera.total > 0
    ? await listarAuditoria(prisma, { ...consulta, page: primera.paginas })
    : primera;
  const { items, total } = auditoria;
  const totalRegistros = totalSinFiltros ?? total;
  // Nombres de catálogo (área, base, finalidad…) para los cambios del RAT: solo si la página tiene filas del RAT con valores.
  const conCambiosRat = items.some((e) => e.entidad === "rat" && (e.valor_anterior || e.valor_nuevo));
  const nombresRat = conCambiosRat ? await nombresCatalogosRat(prisma) : undefined;

  const enlace = (n: number) => `/panel/auditoria${queryAuditoria(filtros, { page: n, pageSize: auditoria.pageSize === PAGE_SIZE_AUDITORIA ? undefined : auditoria.pageSize })}`;

  return (
    <>
      <CabeceraSeccion
        icono="historial"
        titulo="Auditoría"
        descripcion="Operaciones críticas registradas. Son inmutables: no se pueden editar ni eliminar desde la interfaz."
        cifras={[
          { etiqueta: "Registros", valor: NUMERO.format(totalRegistros) },
          { etiqueta: "Hoy", valor: NUMERO.format(deHoy) },
          { etiqueta: "Fallidos o denegados", valor: NUMERO.format(conFallo), alerta: conFallo > 0 },
        ]}
      />

      <section className="tarjeta vista-auditoria">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Registro de operaciones críticas</h2>
            <p className="muted" aria-live="polite">{plural(total, "resultado")}. No se almacenan contraseñas ni tokens.</p>
          </div>
        </div>

        <form className="barra-filtros" method="get" action="/panel/auditoria" role="search">
          <div>
            <label htmlFor="usuario_id">{puedeCuentas ? "Usuario" : "ID de usuario"}</label>
            {puedeCuentas ? (
              <select id="usuario_id" name="usuario_id" defaultValue={filtros.usuario_id ?? ""}>
                <option value="">Todos los usuarios</option>
                {usuarios.map((u) => (
                  <option key={u.usuario_id} value={u.usuario_id}>{u.nombre}</option>
                ))}
              </select>
            ) : (
              <input
                id="usuario_id"
                name="usuario_id"
                type="text"
                defaultValue={filtros.usuario_id ?? ""}
                maxLength={30}
                pattern="[A-Za-z0-9_\-]{1,30}"
                title="Solo el ID de usuario (letras, números, guion o guion bajo). No ingreses un correo."
                placeholder="Ej.: USR-…"
              />
            )}
          </div>
          <div>
            <label htmlFor="modulo">Módulo</label>
            <select id="modulo" name="modulo" defaultValue={filtros.modulo ?? ""}>
              <option value="">Todos los módulos</option>
              {(ENTIDADES_AUDITADAS as readonly Modulo[]).map((m) => (
                <option key={m} value={m}>{NOMBRE_MODULO[m]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="accion">Acción (empieza por)</label>
            <input id="accion" name="accion" type="text" defaultValue={filtros.accion ?? ""} maxLength={60} placeholder="Ej.: INICIO_SESION" />
          </div>
          <div>
            <label htmlFor="desde">Desde</label>
            <input id="desde" name="desde" type="date" defaultValue={filtros.desdeTexto} />
          </div>
          <div>
            <label htmlFor="hasta">Hasta</label>
            <input id="hasta" name="hasta" type="date" defaultValue={filtros.hastaTexto} />
          </div>
          <div>
            <label htmlFor="orden">Orden</label>
            <select id="orden" name="orden" defaultValue={filtros.orden}>
              <option value="desc">Más reciente primero</option>
              <option value="asc">Más antiguo primero</option>
            </select>
          </div>
          <button className="btn btn-primario" type="submit">Filtrar</button>
          {hayFiltros && <Link className="btn" href="/panel/auditoria">Limpiar filtros</Link>}
        </form>

        {total === 0 ? (
          <EstadoVacio icono="historial">
            {hayFiltros ? "No hay registros que coincidan con los filtros." : "Aún no hay operaciones registradas."}
          </EstadoVacio>
        ) : (
          <>
            <div className="tabla-scroll">
              <table className="tabla tabla-apilable">
                <caption className="sr-only">Operaciones críticas registradas</caption>
                <thead>
                  <tr>
                    <th scope="col" aria-sort={filtros.orden === "asc" ? "ascending" : "descending"}>Fecha y hora</th>
                    <th scope="col">Usuario</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Módulo</th>
                    <th scope="col">Resultado</th>
                    <th scope="col"><span className="sr-only">Detalle</span></th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => {
                    const a = describirAccion(e.accion, CAMPOS_RAT);
                    const modulo = moduloDe(e.entidad);
                    const fecha = fechaHora(e.fecha_hora);
                    const deRat = e.entidad === "rat";
                    const cambios = leerCambios(e.valor_anterior, e.valor_nuevo, deRat ? CAMPOS_RAT : undefined, deRat ? nombresRat : undefined);
                    return (
                      <FilaAuditoria
                        key={e.auditoria_id}
                        className={e.resultado === "EXITO" ? undefined : "fila-alerta"}
                        etiqueta={`${a.nombre}, ${fecha}`}
                        columnas={6}
                        celdas={
                          <>
                            <td data-label="Fecha y hora" className="numero fecha-log">{fecha}</td>
                            <td data-label="Usuario">{e.usuario_nombre ?? e.usuario_id}</td>
                            <td data-label="Acción" className="celda-principal">
                              <AccionLog a={a} conCodigo />
                              {e.responsable_nuevo && <span className="accion-detalle">Operativo asignado: {e.responsable_nuevo}</span>}
                              {e.responsable_anterior && <span className="accion-detalle">Operativo anterior: {e.responsable_anterior}</span>}
                            </td>
                            {/* Módulo como etiqueta de color, con el ID debajo (enlace a la ficha cuando existe). */}
                            <td data-label="Módulo">
                              <span className="dato-doble">
                                {modulo?.tono ? (
                                  <span className={`modulo-etiqueta ${modulo.tono}`}>{modulo.etiqueta}</span>
                                ) : (
                                  <span className="muted">{modulo?.etiqueta ?? "—"}</span>
                                )}
                                {e.entidad_id && (modulo?.ruta ? (
                                  <Link className="id-enlace" href={`${modulo.ruta}/${encodeURIComponent(e.entidad_id)}`}>{e.entidad_id}</Link>
                                ) : (
                                  <code className="id">{e.entidad_id}</code>
                                ))}
                              </span>
                            </td>
                            <td data-label="Resultado">
                              <span className="dato-doble">
                                <ResultadoLog resultado={e.resultado} />
                                <span className="origen-log" aria-label={`Origen ${e.origen}`}>{e.origen}</span>
                              </span>
                            </td>
                          </>
                        }
                        detalle={<DetalleOperacion e={e} a={a} modulo={modulo} fecha={fecha} cambios={cambios} />}
                      />
                    );
                  })}
                </tbody>
              </table>
            </div>
            <nav className="paginacion" aria-label="Paginación de auditoría">
              <span className="muted">Mostrando {auditoria.desde}–{auditoria.hasta} de {total} registros</span>
              <div className="botones">
                {auditoria.anterior ? (
                  <Link className="btn" href={enlace(auditoria.anterior)}>‹ Anterior</Link>
                ) : (
                  <button type="button" className="btn" disabled>‹ Anterior</button>
                )}
                <span className="muted" aria-current="page">Página {auditoria.page} de {auditoria.paginas}</span>
                {auditoria.siguiente ? (
                  <Link className="btn" href={enlace(auditoria.siguiente)}>Siguiente ›</Link>
                ) : (
                  <button type="button" className="btn" disabled>Siguiente ›</button>
                )}
              </div>
            </nav>
          </>
        )}
      </section>
    </>
  );
}

// Detalle completo de un registro, en la franja que se abre bajo la fila: arriba la acción entera (con el ID del
// registro), al medio los datos en una banda horizontal y abajo los cambios, a todo el ancho de la tabla.
function DetalleOperacion({
  e,
  a,
  modulo,
  fecha,
  cambios,
}: {
  e: { auditoria_id: string; usuario_id: string; usuario_nombre: string | null; entidad_id: string | null; resultado: string; origen: string };
  a: AccionLegible;
  modulo: ModuloLog | null;
  fecha: string;
  cambios: ReturnType<typeof leerCambios>;
}) {
  const campos = cambios && cambios.tipo === "campos" ? cambios.filas.length : 0;
  return (
    <div className="detalle-operacion">
      <div className="detalle-operacion-cabecera">
        <div className="detalle-operacion-titular">
          <p className="detalle-operacion-accion">
            {modulo?.tono && <span className={`modulo-etiqueta ${modulo.tono}`}>{modulo.etiqueta}</span>}
            {a.nombre}
          </p>
          {a.detalle && <p className="detalle-operacion-texto">{a.detalle}</p>}
        </div>
        <p className="detalle-operacion-id"><span>Registro</span> <code>{e.auditoria_id}</code></p>
      </div>

      <dl className="detalle-operacion-datos">
        <div><dt>Fecha y hora</dt><dd>{fecha}</dd></div>
        <div><dt>Usuario</dt><dd>{e.usuario_nombre ?? e.usuario_id}<code>{e.usuario_id}</code></dd></div>
        <div><dt>Módulo</dt><dd>{modulo?.etiqueta ?? "—"}{e.entidad_id && <code>{e.entidad_id}</code>}</dd></div>
        <div><dt>Resultado</dt><dd><ResultadoLog resultado={e.resultado} /><code>Origen {e.origen}</code></dd></div>
        <div><dt>Código</dt><dd><code className="detalle-operacion-codigo">{a.codigo}</code></dd></div>
      </dl>

      <div className="detalle-operacion-cambios">
        {cambios ? (
          <>
            <h3>Cambios {campos > 0 && <span>{plural(campos, "campo")}</span>}</h3>
            <DetalleCambios cambios={cambios} />
          </>
        ) : (
          <p className="detalle-operacion-sin"><Icono nombre="info" /> Esta operación no registra valores anterior y nuevo.</p>
        )}
      </div>
    </div>
  );
}
