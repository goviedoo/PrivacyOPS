import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { areasParaFiltro } from "@/modules/rat/service";
import { ESTADO, ESTADOS_REGISTRO } from "@/modules/rat/dominios";
import { NIVELES_RIESGO } from "@/modules/rat/filtros";
import { ETIQUETA_VENCIMIENTO } from "@/modules/rat/vencimiento";
import { leerFiltrosKpis } from "@/modules/kpis/panel";
import { obtenerPanelKpis } from "@/modules/kpis/consultas";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { Indicador } from "../_components/indicador";
import { EstadoAccionBadge, NivelRiesgoBadge, SEG_NIVEL } from "../_components/insignias";
import { plural, textoTermino } from "../_components/texto";
import { enUrlParams } from "../_components/params";
import estilos from "./riesgos.module.css";

const FECHA_DIA = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fechaDia = (d: Date | null) => (d ? FECHA_DIA.format(d) : "Sin fecha");
const isoDia = (d?: Date) => d?.toISOString().slice(0, 10) ?? "";

// Tramos de la barra "RAT por estado" (mismos colores que en Inicio).
const TRAMO_ESTADO: Record<string, { etiqueta: string; clase: string }> = {
  [ESTADO.BORRADOR]: { etiqueta: "Borrador", clase: "seg-borrador" },
  [ESTADO.EN_REVISION]: { etiqueta: "En revisión", clase: "seg-revision" },
  [ESTADO.VALIDADO]: { etiqueta: "Validado", clase: "seg-validado" },
  [ESTADO.DADO_DE_BAJA]: { etiqueta: "Dado de baja", clase: "seg-baja" },
};
const CLASE_VENCIMIENTO: Record<string, string> = {
  VIGENTE: "badge badge-exito",
  POR_VENCER: "badge badge-advertencia",
  VENCIDO: "badge badge-peligro",
  SIN_FECHA: "badge",
};
// Días de calendario desde hoy (Santiago) hasta una fecha DATE (medianoche UTC).
const HOY_SANTIAGO = new Intl.DateTimeFormat("en-CA", { timeZone: "America/Santiago" });
const diasHasta = (d: Date, hoy: Date) => Math.round((Date.parse(d.toISOString().slice(0, 10)) - Date.parse(HOY_SANTIAGO.format(hoy))) / 86_400_000);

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
  const hoy = new Date();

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
        <Indicador etiqueta="Acciones de mitigación vencidas" valor={p.acciones.vencidas} detalle={`${plural(p.acciones.pendientes, "acción", "acciones")} sin completar`} icono="alerta" tono={p.acciones.vencidas > 0 ? "peligro" : "info"} />
      </div>

      <div className={estilos.dosColumnas}>
        <section className="tarjeta">
          <h2>RAT por estado</h2>
          <p className="muted">Todos los RAT que cumplen los filtros</p>
          <div className="bloque-tarjeta">
            <div
              className="barra-segmentada"
              role="img"
              aria-label={p.total > 0 ? p.por_estado.map((e) => `${TRAMO_ESTADO[e.estado]?.etiqueta ?? e.estado}: ${e.n}`).join(", ") : "Sin RAT que coincidan"}
            >
              {p.por_estado.filter((e) => e.n > 0).map((e) => (
                <span key={e.estado} className={TRAMO_ESTADO[e.estado]?.clase} style={{ flexGrow: e.n }} title={`${TRAMO_ESTADO[e.estado]?.etiqueta ?? e.estado}: ${e.n} de ${p.total}`} />
              ))}
            </div>
            <ul className="leyenda-estados">
              {p.por_estado.map((e) => (
                <li key={e.estado} className={e.n === 0 ? "en-cero" : undefined}>
                  <span className={`leyenda-punto ${TRAMO_ESTADO[e.estado]?.clase ?? ""}`} aria-hidden="true" />
                  <span>{TRAMO_ESTADO[e.estado]?.etiqueta ?? e.estado}</span>
                  <strong>{e.n}</strong>
                  <small>{p.total > 0 ? `${Math.round((e.n / p.total) * 100)}%` : "—"}</small>
                </li>
              ))}
            </ul>
          </div>
        </section>
        <section className="tarjeta">
          <h2>RAT vigentes por nivel de riesgo</h2>
          <p className="muted residual-promedio">
            Riesgo residual promedio: {p.residual_promedio ? <NivelRiesgoBadge nivel={p.residual_promedio} /> : <strong>sin evaluaciones</strong>}
          </p>
          <div className="bloque-tarjeta">
            {p.vigentes === 0 && (
              <p className="aviso aviso-compacto">Aún no hay RAT validados: el riesgo consolidado solo considera tratamientos validados.</p>
            )}
            <ul className="niveles-riesgo">
              {p.por_nivel.map((x) => (
                <li key={x.nivel} className={x.n === 0 ? "en-cero" : undefined}>
                  <span className="nivel-nombre"><span className={`leyenda-punto ${SEG_NIVEL[x.nivel] ?? "seg-sin"}`} aria-hidden="true" />{x.nivel}</span>
                  <span className="barra-nivel" role="img" aria-label={`${x.nivel}: ${x.n}`}>
                    <span className={SEG_NIVEL[x.nivel] ?? "seg-sin"} style={{ width: `${Math.round((x.n * 100) / maxNivel)}%` }} />
                  </span>
                  <strong>{x.n}</strong>
                </li>
              ))}
            </ul>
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
            <table className="tabla tabla-apilable">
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
                    <td className="actividad celda-principal">{r.actividad_tratamiento}</td>
                    <td data-label="Riesgo inherente"><NivelRiesgoBadge nivel={r.inherente} /></td>
                    <td data-label="Riesgo residual"><NivelRiesgoBadge nivel={r.residual} vacio="Sin evaluar" /></td>
                    <td data-label="Estado"><span className={CLASE_VENCIMIENTO[r.vencimiento] ?? "badge"}>{ETIQUETA_VENCIMIENTO[r.vencimiento]}</span></td>
                    <td data-label="Controles">{plural(r.controles, "control", "controles")}</td>
                    <td className="celda-accion"><Link className="btn" href={`/panel/rat/${r.tratamiento_id}`}>Ver</Link></td>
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
          <p className="muted">{p.acciones.pendientes} sin completar · {plural(p.acciones.vencidas, "vencida")}</p>
          <div className="bloque-tarjeta">
            {p.acciones.lista.length === 0 ? (
              <EstadoVacio icono="check">No hay acciones pendientes.</EstadoVacio>
            ) : (
              <ul className="lista-alertas">
                {p.acciones.lista.map((a) => (
                  <li key={a.accion_mitigacion_id} className={a.vencida ? "alerta-alta" : a.estado === "EN_CURSO" ? undefined : "alerta-media"}>
                    <div>
                      <Link className="alerta-titulo" href={`/panel/rat/${a.tratamiento_id}`}>{a.accion_mitigacion_id} · {a.tratamiento_id}</Link>
                      <span className="alerta-detalle">
                        Término: {fechaDia(a.fecha_termino)} · <span className={a.vencida ? "texto-peligro" : undefined}>{textoTermino(diasHasta(a.fecha_termino, hoy))}</span>
                      </span>
                    </div>
                    <EstadoAccionBadge estado={a.estado} vencida={a.vencida} />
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
