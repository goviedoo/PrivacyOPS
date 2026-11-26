import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { ESTADOS_INCIDENTE, ETIQUETA_ESTADO } from "@/modules/incidentes/estados";
import { leerFiltrosIncidentes, queryIncidentes } from "@/modules/incidentes/filtros";
import { listarIncidentes, opcionesIncidentes } from "@/modules/incidentes/service";
import { NIVELES } from "@/modules/riesgos/matriz";
import { Icono } from "../../_components/iconos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { fechaCorta } from "../_components/fecha";
import { enUrlParams } from "../_components/params";
import { EstadoIncidenteBadge, NivelBadge } from "./_components/insignias";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-26: historial de incidentes. Solo Auditor y Superadministrador. Filtros en la URL (datos de sistema, no personales).
export default async function ListaIncidentes({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "incidentes", "consultar"))) return <AccesoDenegado />;

  // Un filtro no válido en la URL se descarta (la API, en cambio, responde 422).
  const { filtros, page, pageSize } = leerFiltrosIncidentes(enUrlParams(await searchParams));
  const [lista, opciones] = await Promise.all([listarIncidentes(prisma, filtros, { page, pageSize }), opcionesIncidentes(prisma)]);
  const puedeGestionar = puede(sesion.rol, "incidentes", "gestionar");
  const hayFiltros = Object.keys(filtros).length > 0;
  const { total } = lista;

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Cumplimiento · Ley 21.719</span>
          <h1>Incidentes</h1>
          <p className="muted">Incidentes y ataques registrados a nivel de sistema.</p>
        </div>
        {puedeGestionar && <Link className="btn btn-primario" href="/panel/incidentes/nuevo"><Icono nombre="mas" /> Nuevo incidente</Link>}
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Historial de incidentes</h2>
            <p className="muted" aria-live="polite">{total === 1 ? "1 resultado" : `${total} resultados`}</p>
          </div>
        </div>

        <form className="barra-filtros" method="get" action="/panel/incidentes" role="search">
          <div className="busqueda">
            <label htmlFor="q">Buscar</label>
            <input id="q" name="q" type="search" defaultValue={filtros.q ?? ""} maxLength={100} placeholder="ID, tipo o sistema" />
          </div>
          <div>
            <label htmlFor="estado">Estado</label>
            <select id="estado" name="estado" defaultValue={filtros.estado ?? ""}>
              <option value="">Todos los estados</option>
              {ESTADOS_INCIDENTE.map((e) => <option key={e} value={e}>{ETIQUETA_ESTADO[e]}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="severidad">Severidad</label>
            <select id="severidad" name="severidad" defaultValue={filtros.severidad ?? ""}>
              <option value="">Toda severidad</option>
              {NIVELES.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="tipo">Tipo</label>
            <select id="tipo" name="tipo" defaultValue={filtros.tipo ?? ""}>
              <option value="">Todos los tipos</option>
              {opciones.tipos.map((t) => <option key={t} value={t}>{t}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="rat">RAT vinculado</label>
            <select id="rat" name="rat" defaultValue={filtros.rat ?? ""}>
              <option value="">Todos</option>
              {opciones.rats.map((r) => <option key={r.tratamiento_id} value={r.tratamiento_id}>{r.tratamiento_id} · {r.actividad_tratamiento}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="desde">Desde</label>
            <input id="desde" name="desde" type="date" defaultValue={filtros.desde ?? ""} />
          </div>
          <div>
            <label htmlFor="hasta">Hasta</label>
            <input id="hasta" name="hasta" type="date" defaultValue={filtros.hasta ?? ""} />
          </div>
          <button className="btn btn-primario" type="submit">Buscar</button>
          {hayFiltros && <Link className="btn" href="/panel/incidentes">Limpiar filtros</Link>}
        </form>

        {total === 0 ? (
          <EstadoVacio icono="alerta">
            {hayFiltros ? "No hay incidentes que coincidan con los filtros." : "Aún no hay incidentes registrados."}
          </EstadoVacio>
        ) : (
          <>
            <div className="tabla-scroll">
              <table className="tabla">
                <caption className="sr-only">Incidentes, del más reciente al más antiguo</caption>
                <thead>
                  <tr>
                    <th scope="col">ID</th>
                    <th scope="col">Tipo de incidente</th>
                    <th scope="col">Fecha</th>
                    <th scope="col">Sistemas afectados</th>
                    <th scope="col">RAT vinculados</th>
                    <th scope="col">Severidad</th>
                    <th scope="col">Estado</th>
                    <th scope="col">Reporte</th>
                    <th scope="col" aria-label="Abrir" />
                  </tr>
                </thead>
                <tbody>
                  {lista.items.map((i) => (
                    <tr key={i.incidente_sys_id}>
                      <td className="id"><Link href={`/panel/incidentes/${i.incidente_sys_id}`}>{i.incidente_sys_id}</Link></td>
                      <td className="actividad">{i.tipo}</td>
                      <td>{fechaCorta(i.fecha_hora)}</td>
                      <td>{i.sistemas_afectados}</td>
                      <td>{i.rats.length ? i.rats.join(", ") : "—"}</td>
                      <td><NivelBadge nivel={i.severidad} /></td>
                      <td><EstadoIncidenteBadge estado={i.estado} /></td>
                      {/* Reportes (HU-28) fuera de este alcance: aún no hay estado de reporte. */}
                      <td className="muted">—</td>
                      <td className="chevron">
                        <Link href={`/panel/incidentes/${i.incidente_sys_id}`} aria-label={`Abrir ${i.incidente_sys_id}`}><Icono nombre="derecha" /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="paginacion" aria-label="Paginación de incidentes">
              <span className="muted">Mostrando {lista.desde}–{lista.hasta} de {total}</span>
              <div className="botones">
                {lista.anterior ? (
                  <Link className="btn" href={`/panel/incidentes${queryIncidentes(filtros, { page: lista.anterior })}`}>‹ Anterior</Link>
                ) : (
                  <button type="button" className="btn" disabled>‹ Anterior</button>
                )}
                <span className="muted" aria-current="page">Página {lista.page} de {lista.paginas}</span>
                {lista.siguiente ? (
                  <Link className="btn" href={`/panel/incidentes${queryIncidentes(filtros, { page: lista.siguiente })}`}>Siguiente ›</Link>
                ) : (
                  <button type="button" className="btn" disabled>Siguiente ›</button>
                )}
              </div>
            </nav>
          </>
        )}
        <p className="nota-tarjeta">No se permite eliminar incidentes; el cierre se realiza con resumen de seguimiento y queda auditado.</p>
      </section>
    </>
  );
}
