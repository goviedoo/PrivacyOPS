import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { leerPaginacion } from "@/lib/paginacion";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { areasParaFiltro, listarBandejaRat } from "@/modules/rat/service";
import { ESTADOS_REGISTRO } from "@/modules/rat/dominios";
import { FILTRO_VENCIMIENTO, NIVELES_RIESGO, leerFiltrosRat, queryRat, type OrdenRat } from "@/modules/rat/filtros";
import { ETIQUETA_VENCIMIENTO, type EstadoVencimiento } from "@/modules/rat/vencimiento";
import { Icono } from "../../_components/iconos";
import { EstadoVacio } from "../_components/estado";
import { EstadoRatBadge } from "../_components/insignias";
import { enUrlParams } from "../_components/params";

// Fechas de calendario (DATE de MySQL llegan a medianoche UTC): se formatean en UTC para no perder un día.
const FECHA_DIA = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fechaDia = (d: Date | null) => (d ? FECHA_DIA.format(d) : "Sin fecha");

const CLASE_VENCIMIENTO: Record<EstadoVencimiento, string> = {
  VIGENTE: "badge badge-exito",
  POR_VENCER: "badge badge-advertencia",
  VENCIDO: "badge badge-peligro",
  SIN_FECHA: "badge",
};

const CLASE_RIESGO: Record<string, string> = {
  Alto: "badge badge-peligro",
  Medio: "badge badge-advertencia",
  Bajo: "badge badge-exito",
};

// Columnas ordenables: clave de la URL y etiqueta del encabezado. El orden por defecto es el de creación.
const COLUMNAS: { orden: OrdenRat; etiqueta: string }[] = [
  { orden: "id", etiqueta: "ID" },
  { orden: "actividad", etiqueta: "Actividad" },
  { orden: "area", etiqueta: "Área" },
  { orden: "estado", etiqueta: "Estado" },
  { orden: "vencimiento", etiqueta: "Vencimiento" },
];

const OPCIONES_VENCIMIENTO: [keyof typeof FILTRO_VENCIMIENTO | "", string][] = [
  ["", "Todos los vencimientos"],
  ["por_vencer", "Por vencer"],
  ["vencido", "Vencidos"],
  ["vigente", "Vigentes"],
  ["sin_fecha", "Sin fecha"],
];

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-19: bandeja RAT. Solo Auditor y Superadministrador (matriz: rat · consultar). Filtros y orden viven en la URL.
export default async function ListaRat({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "rat", "consultar"))) return <AccesoDenegado />;

  const sp = enUrlParams(await searchParams);
  const filtros = leerFiltrosRat(sp);
  const { page, pageSize } = leerPaginacion(sp);
  const [lista, areas] = await Promise.all([
    listarBandejaRat(prisma, filtros, { page, pageSize }),
    areasParaFiltro(prisma),
  ]);
  const puedeGestionar = puede(sesion.rol, "rat", "gestionar");
  const hayFiltros = Boolean(filtros.q || filtros.estado || filtros.area || filtros.riesgo || filtros.vencimiento);
  const { total } = lista;
  const cuenta = total === 1 ? "1 resultado" : `${total} resultados`;

  // Encabezado ordenable: el mismo orden invierte el sentido; uno nuevo empieza ascendente.
  const enlaceOrden = (orden: OrdenRat) => {
    const dir = filtros.orden === orden && filtros.dir === "asc" ? "desc" : "asc";
    return `/panel/rat${queryRat({ ...filtros, orden, dir })}`;
  };
  const ariaOrden = (orden: OrdenRat): "ascending" | "descending" | "none" =>
    filtros.orden !== orden ? "none" : filtros.dir === "asc" ? "ascending" : "descending";

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Cumplimiento · Ley 21.719</span>
          <h1>Registro de tratamientos (RAT)</h1>
          <p className="muted">Inventario de las actividades de tratamiento de datos personales de la organización.</p>
        </div>
        {puedeGestionar && <Link className="btn btn-primario" href="/panel/rat/nuevo"><Icono nombre="mas" /> Nuevo RAT</Link>}
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Tratamientos registrados</h2>
            <p className="muted" aria-live="polite">{cuenta}</p>
          </div>
        </div>

        <form className="barra-filtros" method="get" action="/panel/rat" role="search">
          <div className="busqueda">
            <label htmlFor="q">Buscar</label>
            <input id="q" name="q" type="search" defaultValue={filtros.q ?? ""} maxLength={100} placeholder="ID, actividad, finalidad o área" />
          </div>
          <div>
            <label htmlFor="estado">Estado</label>
            <select id="estado" name="estado" defaultValue={filtros.estado ?? ""}>
              <option value="">Todos los estados</option>
              {ESTADOS_REGISTRO.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="area">Área</label>
            <select id="area" name="area" defaultValue={filtros.area ?? ""}>
              <option value="">Todas las áreas</option>
              {areas.map((a) => <option key={a.area_prop_id} value={a.area_prop_id}>{a.nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="riesgo">Nivel de riesgo</label>
            <select id="riesgo" name="riesgo" defaultValue={filtros.riesgo ?? ""}>
              <option value="">Todos los niveles</option>
              {NIVELES_RIESGO.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="vencimiento">Vencimiento</label>
            <select id="vencimiento" name="vencimiento" defaultValue={filtros.vencimiento ?? ""}>
              {OPCIONES_VENCIMIENTO.map(([valor, texto]) => <option key={valor} value={valor}>{texto}</option>)}
            </select>
          </div>
          {filtros.orden !== "creado" && <input type="hidden" name="orden" value={filtros.orden} />}
          {filtros.dir !== "asc" && <input type="hidden" name="dir" value={filtros.dir} />}
          <button className="btn btn-primario" type="submit">Buscar</button>
          {hayFiltros && <Link className="btn" href="/panel/rat">Limpiar filtros</Link>}
        </form>

        {total === 0 ? (
          <EstadoVacio icono="documento">
            {hayFiltros ? "No hay RAT que coincidan con los filtros." : "Aún no hay tratamientos registrados."}
            {!hayFiltros && puedeGestionar && <> Crea el primero con «Nuevo RAT».</>}
          </EstadoVacio>
        ) : (
          <>
            <div className="tabla-scroll">
              <table className="tabla tabla-apilable tabla-ordenable">
                <caption className="sr-only">Actividades de tratamiento, ordenadas por {COLUMNAS.find((c) => c.orden === filtros.orden)?.etiqueta ?? "creación"}</caption>
                <thead>
                  <tr>
                    {COLUMNAS.map((c) => (
                      <th key={c.orden} scope="col" aria-sort={ariaOrden(c.orden)}>
                        <Link href={enlaceOrden(c.orden)}>{c.etiqueta}</Link>
                      </th>
                    ))}
                    <th scope="col" className="sin-orden">Finalidad</th>
                    <th scope="col" className="sin-orden">Riesgo</th>
                    <th scope="col" className="sin-orden">Completitud</th>
                    <th scope="col" className="sin-orden" aria-label="Abrir" />
                  </tr>
                </thead>
                <tbody>
                  {lista.items.map((r) => (
                    <tr key={r.tratamiento_id}>
                      <td data-label="ID" className="id">
                        <Link href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id}</Link>
                      </td>
                      <td data-label="Actividad" className="actividad celda-principal">{r.actividad_tratamiento}</td>
                      <td data-label="Área">{r.area}</td>
                      <td data-label="Estado"><EstadoRatBadge estado={r.estado_registro} /></td>
                      {/* El vencimiento se calcula desde la última revisión (12 meses): van juntos en una celda. */}
                      <td data-label="Vencimiento">
                        <span className="celda-pila">
                          <span className={CLASE_VENCIMIENTO[r.vencimiento]}>{ETIQUETA_VENCIMIENTO[r.vencimiento]}</span>
                          {r.fecha_vencimiento && <small className="numero">Vence {fechaDia(r.fecha_vencimiento)}</small>}
                          <small className="numero">{r.fecha_ultima_revision ? `Revisado ${fechaDia(r.fecha_ultima_revision)}` : "Sin revisión registrada"}</small>
                        </span>
                      </td>
                      <td data-label="Finalidad" className="celda-texto">{r.finalidad}</td>
                      <td data-label="Riesgo"><span className={CLASE_RIESGO[r.nivel_riesgo] ?? "badge"}>{r.nivel_riesgo}</span></td>
                      <td data-label="Completitud">
                        <span className="completitud">
                          <span className="numero">{r.completitud}%</span>
                          <span className="completitud-barra" aria-hidden="true"><span style={{ width: `${r.completitud}%` }} /></span>
                        </span>
                      </td>
                      <td className="chevron celda-accion">
                        <Link href={`/panel/rat/${r.tratamiento_id}`} aria-label={`Abrir ${r.tratamiento_id}`}><Icono nombre="derecha" /></Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="paginacion" aria-label="Paginación de RAT">
              <span className="muted">Mostrando {lista.desde}–{lista.hasta} de {total}</span>
              <div className="botones">
                {lista.anterior ? (
                  <Link className="btn" href={`/panel/rat${queryRat(filtros, { page: lista.anterior })}`}>‹ Anterior</Link>
                ) : (
                  <button type="button" className="btn" disabled>‹ Anterior</button>
                )}
                <span className="muted" aria-current="page">Página {lista.page} de {lista.paginas}</span>
                {lista.siguiente ? (
                  <Link className="btn" href={`/panel/rat${queryRat(filtros, { page: lista.siguiente })}`}>Siguiente ›</Link>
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
