import Link from "next/link";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { Icono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { AccionPendiente, Filtros, Interruptor } from "../_components/vista-previa";
import { REPORTES, TONO_ENVIO } from "../_datos/ejemplo";

// Vista previa con datos de ejemplo. Requiere reportes · consultar (HU-05).
export default async function Reportes() {
  if (await paginaDenegada(await sesionActual(), "reportes", "consultar")) return <AccesoDenegado />;
  const cuenta = (e: string) => REPORTES.filter((r) => r.estado === e).length;
  const resumen = ["Enviado", "Pendiente", "Simulado", "Fallido"].map((e) => ({ e, n: cuenta(e) }));
  const incidentes = [...new Set(REPORTES.map((r) => r.incidente))].sort();

  return (
    <>
      <CabeceraVistaPrevia
        icono="herramienta"
        titulo="Reportes de mitigación"
        descripcion="Reportes PDF de mitigación y de incidentes de alto riesgo, con su historial de entrega."
        acciones={<AccionPendiente clase="btn btn-primario" icono="documento">Generar reporte</AccionPendiente>}
      />

      <div className="rejilla-reportes">
        <section className="tarjeta tarjeta-tabla">
          <div className="cabecera-tarjeta">
            <div>
              <h2>Historial de reportes</h2>
              <p className="muted">
                {REPORTES.length} generados ·{" "}
                {resumen.map((r, i) => (
                  <span key={r.e}>{i > 0 && " · "}<span className={r.e === "Fallido" && r.n ? "texto-peligro" : undefined}>{r.n} {r.e.toLowerCase()}{r.n === 1 ? "" : "s"}</span></span>
                ))}
              </p>
            </div>
          </div>
          <Filtros
            busqueda="Buscar ID, incidente o hash"
            total={REPORTES.length}
            unidad="reportes"
            selectores={[
              { campo: "tipo", etiqueta: "Todos los tipos", opciones: ["Mitigación", "Alto riesgo"] },
              { campo: "estado", etiqueta: "Todos los estados", opciones: Object.keys(TONO_ENVIO) },
              { campo: "incidente", etiqueta: "Todos los incidentes", opciones: incidentes },
            ]}
          >
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>ID</th>
                    <th>Tipo</th>
                    <th>Incidente</th>
                    <th>Fecha</th>
                    <th>Destinatario</th>
                    <th>Estado</th>
                    <th>Hash</th>
                    <th aria-label="Descargar" />
                  </tr>
                </thead>
                <tbody>
                  {REPORTES.map((r) => (
                    <tr key={r.id} data-buscar={`${r.id} ${r.incidente} ${r.hash}`} data-tipo={r.tipo} data-estado={r.estado} data-incidente={r.incidente}>
                      <td className="id">{r.id}</td>
                      <td className="actividad">{r.tipo}</td>
                      <td className="id-suave"><Link href={`/panel/incidentes/${r.incidente}`}>{r.incidente}</Link></td>
                      <td className="numero">{r.fecha}</td>
                      <td className="valor-largo">{r.destinatario ?? <span className="muted">Sin envío real</span>}</td>
                      <td><span className={TONO_ENVIO[r.estado]}>{r.estado}</span></td>
                      <td><code className="hash" title="Hash de integridad (abreviado)">{r.hash}</code></td>
                      <td className="chevron">
                        <AccionPendiente clase="btn-icono" icono="descargar"><span className="sr-only">Descargar {r.id}</span></AccionPendiente>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Filtros>
        </section>

        <section className="tarjeta">
          <h2>Configuración de entrega</h2>
          <p className="muted">Una sola dirección activa para reportes en el MVP.</p>
          <form className="formulario-entrega">
            <div className="campo">
              <label htmlFor="destino">Correo destinatario</label>
              <input id="destino" type="email" defaultValue="apdp@protecciondatos.cl" />
            </div>
            <div className="campo">
              <label htmlFor="asunto">Asunto del correo</label>
              <input id="asunto" type="text" defaultValue="Reporte de incidente · APDP" />
            </div>
            <Interruptor etiqueta="Modo simulación" inicial ayuda="No se envían correos reales: cada intento queda como Simulado y se audita." />
            <AccionPendiente clase="btn btn-primario" icono="guardar">Guardar configuración</AccionPendiente>
          </form>
        </section>
      </div>
      <p className="nota-pie"><Icono nombre="candado" /> Los reportes y sus entregas son inmutables: no se pueden editar ni eliminar desde la interfaz.</p>
    </>
  );
}
