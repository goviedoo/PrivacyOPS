import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { Icono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { AccionPendiente, MatrizRiesgo } from "../_components/vista-previa";
import { ACCIONES_MITIGACION, ESTADO_TRATAMIENTOS, NIVELES, RAT_POR_NIVEL, RIESGO_CONSOLIDADO, TONO_NIVEL } from "../_datos/ejemplo";

const CLASE_BARRA = { Bajo: "seg-exito", Medio: "seg-advertencia", Alto: "seg-alerta", Crítico: "seg-peligro" } as const;
const TONO_ACCION: Record<string, string> = { Vencida: "badge badge-peligro", "En curso": "badge badge-info", Pendiente: "badge" };

// Vista previa con datos de ejemplo. Requiere riesgos · consultar (HU-05).
export default async function Riesgos() {
  if (await paginaDenegada(await sesionActual(), "riesgos", "consultar")) return <AccesoDenegado />;
  const { aprobados, revision, borradores, completitud } = ESTADO_TRATAMIENTOS;
  const registrados = aprobados + revision + borradores;
  const maxNivel = Math.max(...Object.values(RAT_POR_NIVEL));
  const altos = RAT_POR_NIVEL.Alto + RAT_POR_NIVEL.Crítico;
  const vencidas = ACCIONES_MITIGACION.filter((a) => a.estado === "Vencida").length;

  return (
    <>
      <CabeceraVistaPrevia
        titulo="Riesgos y KPIs"
        descripcion="Riesgo de los tratamientos vigentes y avance del plan de mitigación."
        acciones={<AccionPendiente icono="descargar">Exportar panel</AccionPendiente>}
      />

      <div className="rejilla-riesgos">
        <section className="tarjeta">
          <h2>Matriz de riesgo</h2>
          <p className="muted">Selecciona una celda para clasificar un tratamiento.</p>
          <MatrizRiesgo probabilidad="Alto" impacto="Alto" seleccionable />
        </section>

        <section className="tarjeta">
          <h2>Indicadores del programa</h2>
          <dl className="kpis">
            <div><dt>RAT aprobados</dt><dd>{aprobados}<small>de {registrados}</small></dd></div>
            <div><dt>Completitud promedio</dt><dd>{completitud}<small>%</small></dd></div>
            <div><dt>Riesgos altos o críticos</dt><dd className={altos ? "texto-alerta" : undefined}>{altos}</dd></div>
            <div><dt>Acciones vencidas</dt><dd className={vencidas ? "texto-peligro" : undefined}>{vencidas}</dd></div>
          </dl>
          <h3 className="subtitulo">RAT por nivel de riesgo</h3>
          <ul className="barras-nivel">
            {NIVELES.map((n) => (
              <li key={n}>
                <span>{n}</span>
                <span className="barra-pista"><span className={CLASE_BARRA[n]} style={{ width: `${(RAT_POR_NIVEL[n] / maxNivel) * 100}%` }} /></span>
                <strong>{RAT_POR_NIVEL[n]}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Riesgo consolidado de tratamientos</h2>
            <p className="muted">Solo los RAT aprobados se consideran vigentes para KPIs, evaluación de incidentes y reportes.</p>
          </div>
        </div>
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th>ID</th>
                <th>Tratamiento</th>
                <th>Riesgo inherente</th>
                <th aria-label="Reducción" />
                <th>Riesgo residual</th>
                <th>Estado</th>
                <th>Controles</th>
              </tr>
            </thead>
            <tbody>
              {RIESGO_CONSOLIDADO.map((r) => {
                const baja = NIVELES.indexOf(r.residual) < NIVELES.indexOf(r.inherente);
                return (
                  <tr key={r.id}>
                    <td className="id">{r.id}</td>
                    <td className="actividad">{r.tratamiento}</td>
                    <td><span className={TONO_NIVEL[r.inherente]}>{r.inherente}</span></td>
                    <td className="flecha-riesgo" title={baja ? "Los controles reducen el riesgo" : "Sin reducción por controles"}>
                      <Icono nombre="derecha" className={baja ? "icono baja" : "icono"} />
                    </td>
                    <td><span className={TONO_NIVEL[r.residual]}>{r.residual}</span></td>
                    <td>{r.estado === "Vigente" ? <span className="badge badge-exito sin-punto">Vigente</span> : <span className="badge sin-punto">{r.estado}</span>}</td>
                    <td className="numero">{r.controles} {r.controles === 1 ? "control" : "controles"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Plan de mitigación</h2>
            <p className="muted">{ACCIONES_MITIGACION.length} acciones · próxima revisión del comité: 15-11-2026</p>
          </div>
          <AccionPendiente icono="mas">Nueva acción</AccionPendiente>
        </div>
        <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr><th>ID</th><th>Acción</th><th>RAT</th><th>Responsable</th><th>Vence</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {ACCIONES_MITIGACION.map((a) => (
                <tr key={a.id}>
                  <td className="id">{a.id}</td>
                  <td className="actividad">{a.accion}</td>
                  <td className="id-suave">{a.rat}</td>
                  <td>{a.responsable}</td>
                  <td className="numero">{a.vence}</td>
                  <td><span className={TONO_ACCION[a.estado] ?? "badge"}>{a.estado}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </>
  );
}
