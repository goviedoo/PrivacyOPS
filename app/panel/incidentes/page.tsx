import Link from "next/link";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { Icono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { AccionPendiente, Filtros } from "../_components/vista-previa";
import { INCIDENTES, NIVELES, TONO_ESTADO_INCIDENTE, TONO_NIVEL } from "../_datos/ejemplo";

// Vista previa con datos de ejemplo. Requiere incidentes · consultar (HU-05).
export default async function ListaIncidentes() {
  if (await paginaDenegada(await sesionActual(), "incidentes", "consultar")) return <AccesoDenegado />;
  const abiertos = INCIDENTES.filter((i) => i.estado !== "Cerrado").length;
  const altoRiesgo = INCIDENTES.filter((i) => i.severidad === "Crítico" && i.estado !== "Cerrado");
  const ratsVinculados = [...new Set(INCIDENTES.flatMap((i) => i.rats))].sort();

  return (
    <>
      <CabeceraVistaPrevia
        titulo="Incidentes"
        descripcion="Incidentes y ataques registrados a nivel de sistema, con su evaluación de impacto."
        acciones={<AccionPendiente clase="btn btn-primario" icono="mas">Registrar incidente</AccionPendiente>}
      />

      {altoRiesgo.length > 0 && (
        <div className="aviso aviso-error aviso-accion">
          <Icono nombre="alerta" />
          <div>
            <strong>{altoRiesgo.length} incidentes críticos requieren reporte de alto riesgo.</strong>{" "}
            {altoRiesgo.map((i) => i.id).join(" y ")} afectan tratamientos con datos sensibles; la evaluación debe registrar la decisión de notificar a la APDP.
          </div>
          <Link className="btn" href={`/panel/incidentes/${altoRiesgo[altoRiesgo.length - 1].id}`}>Evaluar</Link>
        </div>
      )}

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Incidentes registrados</h2>
            <p className="muted">{INCIDENTES.length} incidentes · {abiertos} sin cerrar</p>
          </div>
        </div>
        <Filtros
          busqueda="Buscar ID, tipo o sistema"
          total={INCIDENTES.length}
          unidad="incidentes"
          selectores={[
            { campo: "estado", etiqueta: "Todos los estados", opciones: Object.keys(TONO_ESTADO_INCIDENTE) },
            { campo: "severidad", etiqueta: "Toda severidad", opciones: NIVELES },
            { campo: "rat", etiqueta: "Todos los RAT", opciones: ratsVinculados },
          ]}
        >
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Tipo de incidente</th>
                  <th>Detección</th>
                  <th>Sistemas afectados</th>
                  <th>RAT</th>
                  <th>Severidad</th>
                  <th>Estado</th>
                  <th aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {INCIDENTES.map((i) => (
                  <tr key={i.id} data-buscar={`${i.id} ${i.tipo} ${i.sistemas}`} data-estado={i.estado} data-severidad={i.severidad} data-rat={i.rats.join("|")}>
                    <td className="id"><Link href={`/panel/incidentes/${i.id}`}>{i.id}</Link></td>
                    <td className="actividad">{i.tipo}</td>
                    <td className="numero">{i.fecha}</td>
                    <td>{i.sistemas}</td>
                    <td className="id-suave">{i.rats.length ? i.rats.join(", ") : "—"}</td>
                    <td><span className={TONO_NIVEL[i.severidad]}>{i.severidad}</span></td>
                    <td><span className={TONO_ESTADO_INCIDENTE[i.estado] ?? "badge"}>{i.estado}</span></td>
                    <td className="chevron">
                      <Link href={`/panel/incidentes/${i.id}`} aria-label={`Abrir ${i.id}`}><Icono nombre="derecha" /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Filtros>
      </section>
      <p className="nota-pie"><Icono nombre="candado" /> Los incidentes no se eliminan: el cierre se registra con motivo y queda auditado.</p>
    </>
  );
}
