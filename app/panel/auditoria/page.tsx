import { Icono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { AccionPendiente, Filtros } from "../_components/vista-previa";
import { AUDITORIA } from "../_datos/ejemplo";

const TOTAL_REGISTROS = 1248;

export default function Auditoria() {
  const usuarios = [...new Set(AUDITORIA.map((a) => a.usuario))].sort();
  const entidades = [...new Set(AUDITORIA.map((a) => a.entidad))].sort();

  return (
    <>
      <CabeceraVistaPrevia
        titulo="Auditoría"
        descripcion="Registro inmutable de operaciones críticas: no se puede editar ni eliminar desde la interfaz."
        acciones={<AccionPendiente icono="descargar">Exportar auditoría</AccionPendiente>}
      />

      <div className="rejilla-auditoria">
        <section className="tarjeta tarjeta-tabla">
          <div className="cabecera-tarjeta">
            <div>
              <h2>Operaciones críticas</h2>
              <p className="muted">Mostrando los registros más recientes de {TOTAL_REGISTROS.toLocaleString("es-CL")}</p>
            </div>
          </div>
          <Filtros
            busqueda="Buscar usuario, acción o ID"
            total={AUDITORIA.length}
            unidad="registros recientes"
            selectores={[
              { campo: "usuario", etiqueta: "Todos los usuarios", opciones: usuarios },
              { campo: "entidad", etiqueta: "Todos los módulos", opciones: entidades },
              { campo: "resultado", etiqueta: "Todo resultado", opciones: ["Éxito", "Fallido"] },
            ]}
          >
            <div className="tabla-contenedor">
              <table className="tabla tabla-auditoria">
                <thead>
                  <tr><th>Fecha y hora</th><th>Usuario</th><th>Acción</th><th>Entidad</th><th>Resultado</th><th>Origen</th></tr>
                </thead>
                <tbody>
                  {AUDITORIA.map((a, i) => (
                    <tr key={i} data-buscar={`${a.usuario} ${a.accion} ${a.entidadId}`} data-usuario={a.usuario} data-entidad={a.entidad} data-resultado={a.exito ? "Éxito" : "Fallido"}>
                      <td className="numero"><span className="fecha-log">{a.fecha}<small>{a.hora}</small></span></td>
                      <td>{a.usuario === "Sistema" ? <span className="muted">Sistema</span> : a.usuario}</td>
                      <td className="actividad">{a.accion}</td>
                      <td><span className="entidad-log">{a.entidad}<code>{a.entidadId}</code></span></td>
                      <td>{a.exito ? <span className="badge badge-exito">Éxito</span> : <span className="badge badge-peligro">Fallido</span>}</td>
                      <td><span className="origen-log">{a.origen}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Filtros>
        </section>

        <section className="tarjeta">
          <h2>Retención y trazabilidad</h2>
          <p className="muted">El período de retención es configurable.</p>
          <div className="retencion">
          <dl className="kpis">
            <div><dt>Registros inmutables</dt><dd>{TOTAL_REGISTROS.toLocaleString("es-CL")}</dd></div>
            <div><dt>Retención actual</dt><dd>365<small>días</small></dd></div>
            <div><dt>Última exportación</dt><dd className="kpi-texto">15-10-2026 · 14:00</dd></div>
          </dl>
          <div className="campo">
            <label htmlFor="retencion">Período de retención</label>
            <select id="retencion" defaultValue="365">
              <option value="180">180 días</option>
              <option value="365">365 días</option>
              <option value="730">2 años</option>
              <option value="1825">5 años</option>
            </select>
          </div>
          <p className="aviso"><Icono nombre="candado" /> Los registros no guardan contraseñas, tokens ni datos personales sensibles.</p>
          </div>
        </section>
      </div>
    </>
  );
}
