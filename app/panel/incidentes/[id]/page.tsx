import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { ETIQUETA_ESTADO, type EstadoIncidente } from "@/modules/incidentes/estados";
import { esAltoRiesgo } from "@/modules/incidentes/reglas";
import { obtenerIncidente } from "@/modules/incidentes/service";
import { NIVELES, nivelDeMatriz, type Nivel } from "@/modules/riesgos/matriz";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { fechaCorta, fechaHora } from "../../_components/fecha";
import { EstadoRatBadge } from "../../_components/insignias";
import { AccionesEstado } from "../_components/acciones-estado";
import { FormularioEvaluacion } from "../_components/formulario-evaluacion";
import { EstadoIncidenteBadge, NivelBadge } from "../_components/insignias";
import estilos from "../_components/incidentes.module.css";

const SI_NO: Record<string, string> = { SI: "Sí", NO: "No", PENDIENTE: "Pendiente" };
const etiquetaEstado = (e: string | null) => (e ? (ETIQUETA_ESTADO[e as EstadoIncidente] ?? e) : "");
const IMPACTOS_DESC = [...NIVELES].reverse();
const CLASE_CELDA: Record<Nivel, string> = { Bajo: estilos.bajo, Medio: estilos.medio, Alto: estilos.alto, Crítico: estilos.critico };

// HU-25, HU-26 y HU-27: detalle (mockup pág. 10) con evaluación, RAT vinculados, línea de tiempo y cierre/reapertura.
export default async function DetalleIncidente({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "incidentes", "consultar"))) return <AccesoDenegado />;
  const inc = await obtenerIncidente(prisma, (await params).id);
  if (!inc) notFound();

  const gestionar = puede(sesion.rol, "incidentes", "gestionar");
  const vigente = inc.evaluaciones[0] ?? null;
  const evaluable = inc.estado === "EN_EVALUACION" || inc.estado === "EN_MITIGACION";

  return (
    <>
      <h1>{inc.incidente_sys_id} · {inc.tipo}</h1>
      <div className="encabezado-arco">
        <Link className="btn btn-pill" href="/panel/incidentes">← Volver</Link>
        {inc.severidad && <NivelBadge nivel={inc.severidad} />}
        <EstadoIncidenteBadge estado={inc.estado} />
      </div>

      <div className="detalle-arco">
        <div className={estilos.columna}>
          <section className="tarjeta">
            <h2>Datos del incidente</h2>
            <dl className="ficha ficha-amplia">
              <dt>ID</dt><dd>{inc.incidente_sys_id}</dd>
              <dt>Fecha y hora de detección</dt><dd>{fechaHora(inc.fecha_hora)}</dd>
              <dt>Origen</dt><dd>{inc.origen}</dd>
              <dt>Sistemas afectados</dt><dd className="valor-largo">{inc.sistemas_afectados}</dd>
              <dt>Alcance estimado</dt><dd className="valor-largo">{inc.alcance}</dd>
              <dt>Punto de contacto</dt><dd className="valor-largo">{inc.punto_contacto}</dd>
              <dt>RAT vinculados</dt><dd>{inc.rats.length ? inc.rats.map((r) => r.tratamiento_id).join(", ") : "Sin vínculo"}</dd>
              <dt>Estado</dt><dd>{etiquetaEstado(inc.estado)}</dd>
            </dl>
            <h3 className="subtitulo">Descripción</h3>
            <p className="texto-solicitud">{inc.descripcion}</p>
            <h3 className="subtitulo">Consecuencias estimadas</h3>
            <p className="texto-solicitud">{inc.consecuencias}</p>
            <h3 className="subtitulo">Medidas inmediatas</h3>
            <p className="texto-solicitud">{inc.medidas_inmediatas}</p>
            {inc.resumen_seguimiento && (
              <>
                <h3 className="subtitulo">Resumen de seguimiento (cierre)</h3>
                <p className="texto-solicitud">{inc.resumen_seguimiento}</p>
              </>
            )}
          </section>

          <section className="tarjeta tarjeta-tabla">
            <div className="cabecera-tarjeta"><h2>RAT vinculados</h2></div>
            {inc.rats.length === 0 ? (
              <p className="nota-tarjeta">El incidente no está vinculado a ningún RAT.</p>
            ) : (
              <div className="tabla-scroll">
                <table className="tabla">
                  <thead>
                    <tr>
                      <th scope="col">RAT</th>
                      <th scope="col">Estado</th>
                      <th scope="col">Categorías de datos</th>
                      <th scope="col">Más sensible</th>
                      <th scope="col">Gran escala</th>
                      <th scope="col">Usa IA</th>
                      <th scope="col">EIPD</th>
                      <th scope="col">Riesgo vigente</th>
                    </tr>
                  </thead>
                  <tbody>
                    {inc.rats.map((r) => (
                      <tr key={r.tratamiento_id}>
                        <td className="id"><Link href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id}</Link> <span className="muted">{r.actividad_tratamiento}</span></td>
                        <td><EstadoRatBadge estado={r.estado_registro} /></td>
                        <td>{r.categorias || "—"}</td>
                        <td>{r.categoria_max}{r.sensible && <> <span className="badge badge-peligro">Sensible</span></>}</td>
                        <td>{SI_NO[r.gran_escala] ?? r.gran_escala}</td>
                        <td>{SI_NO[r.usa_ia] ?? r.usa_ia}</td>
                        <td>{r.referencia_eipd ?? "—"}</td>
                        <td><NivelBadge nivel={r.nivel_riesgo} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="tarjeta">
            <h2>Evaluación de impacto</h2>
            {vigente ? (
              <dl className="ficha ficha-amplia">
                <dt>Evaluación</dt><dd>{vigente.eva_incidente_id} · {fechaCorta(vigente.fecha_hora)}{inc.evaluaciones.length > 1 && <span className="muted"> ({inc.evaluaciones.length} evaluaciones registradas)</span>}</dd>
                <dt>Tipología de datos afectados</dt><dd>{vigente.tipologia_datos}</dd>
                <dt>Alcance estimado</dt><dd>{vigente.titulares_afectados.toLocaleString("es-CL")} titulares · {vigente.sistemas_afectados_n} sistemas</dd>
                <dt>Probabilidad / impacto</dt><dd>{vigente.probabilidad} / {vigente.impacto}</dd>
                <dt>Nivel propuesto</dt><dd><NivelBadge nivel={vigente.nivel_propuesto} /></dd>
                <dt>Nivel asignado</dt><dd><NivelBadge nivel={vigente.nivel_asignado} /></dd>
                {vigente.justificacion_ajuste && <><dt>Justificación del ajuste</dt><dd className="valor-largo">{vigente.justificacion_ajuste}</dd></>}
              </dl>
            ) : (
              <p className="muted">{inc.estado === "ABIERTO" ? "Inicia la evaluación para registrar el impacto." : "Aún no hay evaluaciones registradas."}</p>
            )}
            {gestionar && evaluable && (
              <div className="bloque-estado">
                <h3 className="subtitulo">{vigente ? "Registrar nueva evaluación" : "Registrar evaluación"}</h3>
                <FormularioEvaluacion incidenteId={inc.incidente_sys_id} rats={inc.rats} previa={vigente} />
              </div>
            )}
          </section>
        </div>

        <div className={estilos.columna}>
          <section className="tarjeta">
            <h2>Matriz de riesgo</h2>
            <p className="muted">Probabilidad / impacto</p>
            <table className={estilos.matriz}>
              <thead>
                <tr><td />{NIVELES.map((p) => <th key={p} scope="col">Prob. {p}</th>)}</tr>
              </thead>
              <tbody>
                {IMPACTOS_DESC.map((i) => (
                  <tr key={i}>
                    <th scope="row">Impacto {i}</th>
                    {NIVELES.map((p) => {
                      const elegida = vigente?.probabilidad === p && vigente?.impacto === i;
                      const n = nivelDeMatriz(p, i);
                      return <td key={p} className={`${CLASE_CELDA[n]} ${elegida ? estilos.seleccionada : ""}`} aria-current={elegida ? "true" : undefined}>{n}</td>;
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
            {vigente && <p><strong>Probabilidad {vigente.probabilidad} · Impacto {vigente.impacto} → Nivel {nivelDeMatriz(vigente.probabilidad as Nivel, vigente.impacto as Nivel)}</strong></p>}
            <p className="muted">La propuesta del sistema puede ajustarse dejando justificación.</p>
          </section>

          {vigente && (
            <section className={`tarjeta ${esAltoRiesgo(vigente.nivel_asignado) ? estilos.destacado : ""}`}>
              <h2>Decisión de notificación</h2>
              <p className="muted">APDP: Agencia de Protección de Datos Personales</p>
              <p><span className={vigente.notificar_apdp ? "badge badge-peligro" : "badge"}>{vigente.notificar_apdp ? "Sí — notificar" : "No corresponde notificar"}</span></p>
              <h3 className="subtitulo">Fundamento</h3>
              <p className="texto-solicitud">{vigente.fundamento_notificacion}</p>
              {esAltoRiesgo(vigente.nivel_asignado) && (
                <p className="aviso aviso-alerta">Riesgo {vigente.nivel_asignado}: el reporte de mitigación queda pendiente (generación de reportes en una próxima iteración).</p>
              )}
            </section>
          )}

          <section className="tarjeta">
            <h2>Línea de tiempo</h2>
            <ol className="flujo">
              {inc.historial.map((h) => (
                <li key={h.historial_incidente_id} className="paso-flujo hecho">
                  <span className="punto" aria-hidden="true" />
                  <span className="paso-texto">
                    <strong>{h.estado_anterior ? `${etiquetaEstado(h.estado_anterior)} → ${etiquetaEstado(h.estado_nuevo)}` : `Registrado · ${etiquetaEstado(h.estado_nuevo)}`}</strong>
                    <span className="muted">{fechaHora(h.fecha_hora)} · {h.usuario}</span>
                    {h.motivo && <span className="texto-solicitud">{h.motivo}</span>}
                  </span>
                </li>
              ))}
            </ol>
            {gestionar && (
              <div className="bloque-estado">
                <h3 className="subtitulo">Acciones</h3>
                <AccionesEstado incidenteId={inc.incidente_sys_id} estado={inc.estado} />
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
