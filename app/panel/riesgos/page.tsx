import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { areasParaFiltro } from "@/modules/rat/service";
import { ESTADOS_REGISTRO } from "@/modules/rat/dominios";
import { NIVELES_RIESGO } from "@/modules/rat/filtros";
import { ETIQUETA_VENCIMIENTO } from "@/modules/rat/vencimiento";
import { leerFiltrosKpis } from "@/modules/kpis/panel";
import { obtenerPanelKpis } from "@/modules/kpis/consultas";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { Indicador } from "../_components/indicador";
import { EstadoRatBadge } from "../_components/insignias";
import { enUrlParams } from "../_components/params";
import estilos from "./riesgos.module.css";

const FECHA_DIA = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fechaDia = (d: Date | null) => (d ? FECHA_DIA.format(d) : "Sin fecha");
const isoDia = (d?: Date) => d?.toISOString().slice(0, 10) ?? "";

const CLASE_NIVEL: Record<string, string> = {
  Crítico: "badge badge-peligro",
  Alto: "badge badge-peligro",
  Medio: "badge badge-advertencia",
  Bajo: "badge badge-exito",
};
const Nivel = ({ nivel }: { nivel: string | null }) => <span className={CLASE_NIVEL[nivel ?? ""] ?? "badge"}>{nivel ?? "—"}</span>;

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-23: panel de KPIs y riesgo consolidado. Solo Auditor y Superadministrador (matriz: riesgos · consultar).
// Datos agregados de tratamientos y acciones: sin datos de titulares ni responsables (criterio 6).
export default async function RiesgosKpis({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "riesgos", "consultar"))) return <AccesoDenegado />;

  const filtros = leerFiltrosKpis(enUrlParams(await searchParams));
  const [p, areas] = await Promise.all([obtenerPanelKpis(prisma, filtros), areasParaFiltro(prisma)]);
  const hayFiltros = Boolean(filtros.area || filtros.estado || filtros.riesgo || filtros.desde || filtros.hasta);
  const maxNivel = Math.max(1, ...p.por_nivel.map((x) => x.n));

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Cumplimiento · Ley 21.719</span>
          <h1>Riesgos y KPIs</h1>
          <p className="muted">Solo los RAT validados se consideran vigentes para el riesgo consolidado. Los datos se actualizan al recargar la página.</p>
        </div>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <form className={`barra-filtros ${estilos.filtros}`} method="get" action="/panel/riesgos">
          <div>
            <label htmlFor="area">Área</label>
            <select id="area" name="area" defaultValue={filtros.area ?? ""}>
              <option value="">Todas las áreas</option>
              {areas.map((a) => <option key={a.area_prop_id} value={a.area_prop_id}>{a.nombre}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="estado">Estado</label>
            <select id="estado" name="estado" defaultValue={filtros.estado ?? ""}>
              <option value="">Todos los estados</option>
              {ESTADOS_REGISTRO.map((e) => <option key={e} value={e}>{e}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="riesgo">Nivel de riesgo residual</label>
            <select id="riesgo" name="riesgo" defaultValue={filtros.riesgo ?? ""}>
              <option value="">Todos los niveles</option>
              {NIVELES_RIESGO.map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
          </div>
          <div>
            <label htmlFor="desde">Registrado desde</label>
            <input id="desde" name="desde" type="date" defaultValue={isoDia(filtros.desde)} />
          </div>
          <div>
            <label htmlFor="hasta">Registrado hasta</label>
            <input id="hasta" name="hasta" type="date" defaultValue={isoDia(filtros.hasta)} />
          </div>
          <button className="btn btn-primario" type="submit">Filtrar</button>
          {hayFiltros && <Link className="btn" href="/panel/riesgos">Limpiar filtros</Link>}
        </form>
      </section>

      <div className="indicadores">
        <Indicador etiqueta="RAT validados (vigentes)" valor={p.vigentes} detalle={`de ${p.total} registrados`} icono="documento" tono="info" />
        <Indicador etiqueta="Completitud promedio (%)" valor={p.completitud_promedio ?? 0} detalle={p.completitud_promedio === null ? "Sin RAT que coincidan" : "Campos clave del formulario RAT"} icono="check" tono="exito" />
        <Indicador etiqueta="Riesgos altos o críticos" valor={p.altos_criticos} detalle="Residual en tratamientos vigentes" icono="grafico" tono={p.altos_criticos > 0 ? "peligro" : "info"} />
        <Indicador etiqueta="Acciones de mitigación vencidas" valor={p.acciones.vencidas} detalle={`${p.acciones.pendientes} sin completar`} icono="alerta" tono={p.acciones.vencidas > 0 ? "peligro" : "info"} />
      </div>

      <div className={estilos.dosColumnas}>
        <section className="tarjeta">
          <h2>RAT por estado</h2>
          <p className="muted">Todos los RAT que cumplen los filtros</p>
          <div className="bloque-tarjeta">
            {p.por_estado.map((e) => (
              <div key={e.estado} className="estado-fila">
                <div className="estado-cabecera"><EstadoRatBadge estado={e.estado} /><span>{e.n}</span></div>
                <div className="progreso-barra" role="img" aria-label={`${e.estado}: ${e.n} de ${p.total}`}>
                  <span style={{ width: `${p.total ? Math.round((e.n * 100) / p.total) : 0}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
        <section className="tarjeta">
          <h2>RAT vigentes por nivel de riesgo</h2>
          <p className="muted">
            Riesgo residual promedio: <strong>{p.residual_promedio ?? "sin evaluaciones"}</strong>
          </p>
          <div className="bloque-tarjeta">
            {p.por_nivel.map((x) => (
              <div key={x.nivel} className="estado-fila">
                <div className="estado-cabecera"><span>{x.nivel}</span><span>{x.n}</span></div>
                <div className="progreso-barra" role="img" aria-label={`${x.nivel}: ${x.n}`}>
                  <span style={{ width: `${Math.round((x.n * 100) / maxNivel)}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Riesgo consolidado de tratamientos vigentes</h2>
            <p className="muted">Inherente: nivel de la matriz. Residual: nivel asignado tras los controles (evaluación más reciente).</p>
          </div>
        </div>
        {p.consolidado.length === 0 ? (
          <EstadoVacio icono="grafico">No hay tratamientos vigentes que coincidan con los filtros.</EstadoVacio>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <caption className="sr-only">Riesgo consolidado, del residual más alto al más bajo</caption>
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Tratamiento</th>
                  <th scope="col">Riesgo inherente</th>
                  <th scope="col">Riesgo residual</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Controles</th>
                  <th scope="col" aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {p.consolidado.map((r) => (
                  <tr key={r.tratamiento_id}>
                    <td className="id">{r.tratamiento_id}</td>
                    <td className="actividad">{r.actividad_tratamiento}</td>
                    <td><Nivel nivel={r.inherente} /></td>
                    <td><Nivel nivel={r.residual} /></td>
                    <td>{ETIQUETA_VENCIMIENTO[r.vencimiento]}</td>
                    <td>{r.controles === 1 ? "1 control" : `${r.controles} controles`}</td>
                    <td><Link className="btn" href={`/panel/rat/${r.tratamiento_id}`}>Ver</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className={estilos.dosColumnas}>
        <section className="tarjeta">
          <h2>Vencimientos próximos</h2>
          <p className="muted">RAT vigentes por vencer o vencidos según su última revisión</p>
          <div className="bloque-tarjeta">
            {p.vencimientos.length === 0 ? (
              <EstadoVacio icono="check">No hay vencimientos próximos.</EstadoVacio>
            ) : (
              <ul className="lista-alertas">
                {p.vencimientos.map((r) => (
                  <li key={r.tratamiento_id} className={r.vencimiento === "VENCIDO" ? "alerta-alta" : "alerta-media"}>
                    <div>
                      <Link className="alerta-titulo" href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id} · {r.actividad_tratamiento}</Link>
                      <span className="alerta-detalle">{fechaDia(r.fecha_vencimiento)}</span>
                    </div>
                    <span className={r.vencimiento === "VENCIDO" ? "badge badge-peligro" : "badge badge-advertencia"}>{ETIQUETA_VENCIMIENTO[r.vencimiento]}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
        <section className="tarjeta">
          <h2>Acciones de mitigación</h2>
          <p className="muted">{p.acciones.pendientes} sin completar · {p.acciones.vencidas} vencidas</p>
          <div className="bloque-tarjeta">
            {p.acciones.lista.length === 0 ? (
              <EstadoVacio icono="check">No hay acciones pendientes.</EstadoVacio>
            ) : (
              <ul className="lista-alertas">
                {p.acciones.lista.map((a) => (
                  <li key={a.accion_mitigacion_id} className={a.vencida ? "alerta-alta" : "alerta-media"}>
                    <div>
                      <Link className="alerta-titulo" href={`/panel/rat/${a.tratamiento_id}`}>{a.accion_mitigacion_id} · {a.tratamiento_id}</Link>
                      <span className="alerta-detalle">Término: {fechaDia(a.fecha_termino)} · {a.estado === "EN_CURSO" ? "En curso" : "Pendiente"}</span>
                    </div>
                    {a.vencida ? <span className="badge badge-peligro">Vencida</span> : <span className="badge">Pendiente</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
