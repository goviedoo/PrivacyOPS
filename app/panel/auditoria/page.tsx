import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { leerPaginacion, PAGE_SIZE_DEFECTO } from "@/lib/paginacion";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { ENTIDAD_POR_MODULO, ENTIDADES_AUDITADAS, type Modulo } from "@/modules/usuarios/matriz";
import { listarUsuarios } from "@/modules/usuarios/servicio";
import { listarAuditoria } from "@/modules/auditoria/consulta";
import { leerFiltrosAuditoria, queryAuditoria } from "@/modules/auditoria/filtros";
import { describirAccion } from "@/modules/auditoria/etiquetas";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { fechaHora } from "../_components/fecha";
import { ResultadoBadge } from "../_components/insignias";
import { NOMBRE_MODULO } from "../_components/etiquetas";
import { enUrlParams } from "../_components/params";

// Entidad guardada en auditoria.entidad → nombre del módulo que la escribe (matriz). "usuario" se muestra como "Cuentas y roles".
const ETIQUETA_ENTIDAD: Record<string, string> = Object.fromEntries(
  (ENTIDADES_AUDITADAS as readonly Modulo[]).map((m) => [ENTIDAD_POR_MODULO[m], NOMBRE_MODULO[m]]),
);

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-34 y HU-35: registro inmutable de operaciones críticas, solo lectura. Requiere auditoría · consultar.
// Los filtros viven en la URL, pero solo como ID de usuario (nunca correo) y sin otros datos personales.
export default async function Auditoria({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "auditoria", "consultar"))) return <AccesoDenegado />;

  const sp = enUrlParams(await searchParams);
  const filtros = leerFiltrosAuditoria(sp);
  const { page, pageSize } = leerPaginacion(sp);

  // El selector de usuarios muestra cuentas: solo si el rol puede consultarlas (HU-05). Si no, filtro por ID.
  const puedeCuentas = puede(sesion.rol, "cuentas", "consultar");
  const consulta = {
    desde: filtros.desde,
    hasta: filtros.hasta,
    usuario_id: filtros.usuario_id,
    modulo: filtros.modulo,
    accion: filtros.accion,
    orden: filtros.orden,
    pageSize,
  };
  const [primera, usuarios] = await Promise.all([
    listarAuditoria(prisma, { ...consulta, page }),
    puedeCuentas ? listarUsuarios(prisma, {}) : Promise.resolve([]),
  ]);
  // Página fuera de rango (p. ej. la URL apunta más allá del final): se muestra la última página con datos.
  const auditoria = primera.items.length === 0 && primera.total > 0
    ? await listarAuditoria(prisma, { ...consulta, page: primera.paginas })
    : primera;
  const { items, total } = auditoria;

  const hayFiltros = Boolean(filtros.usuario_id || filtros.modulo || filtros.accion || filtros.desde || filtros.hasta);
  const cuenta = total === 1 ? "1 resultado" : `${total} resultados`;
  const enlace = (n: number) => `/panel/auditoria${queryAuditoria(filtros, { page: n, pageSize: auditoria.pageSize === PAGE_SIZE_DEFECTO ? undefined : auditoria.pageSize })}`;

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <h1>Auditoría</h1>
          <p className="muted">Operaciones críticas registradas. Son inmutables: no se pueden editar ni eliminar desde la interfaz.</p>
        </div>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Registro de operaciones críticas</h2>
            <p className="muted" aria-live="polite">{cuenta}. No se almacenan contraseñas ni tokens.</p>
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
                    <th scope="col">Entidad</th>
                    <th scope="col">ID entidad</th>
                    <th scope="col">Resultado</th>
                    <th scope="col">Origen</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => {
                    const a = describirAccion(e.accion);
                    return (
                      <tr key={e.auditoria_id}>
                        <td data-label="Fecha y hora" className="numero">{fechaHora(e.fecha_hora)}</td>
                        <td data-label="Usuario">{e.usuario_nombre ?? e.usuario_id}</td>
                        <td data-label="Acción" className="celda-principal">
                          <span className="accion-log">
                            <strong>{a.nombre}</strong>
                            {a.detalle && <span className="accion-detalle">{a.detalle}</span>}
                            {e.responsable_nuevo && <span className="accion-detalle">Operativo asignado: {e.responsable_nuevo}</span>}
                            {e.responsable_anterior && <span className="accion-detalle">Operativo anterior: {e.responsable_anterior}</span>}
                            <code>{a.codigo}</code>
                          </span>
                        </td>
                        <td data-label="Entidad">{e.entidad ? (ETIQUETA_ENTIDAD[e.entidad] ?? e.entidad) : "—"}</td>
                        <td data-label="ID entidad" className="id">{e.entidad_id ?? "—"}</td>
                        <td data-label="Resultado"><ResultadoBadge resultado={e.resultado} /></td>
                        <td data-label="Origen">{e.origen}</td>
                      </tr>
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
