import Link from "next/link";
import { notFound } from "next/navigation";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { Icono } from "../../../_components/iconos";
import { AccionPendiente, MatrizRiesgo } from "../../_components/vista-previa";
import { INCIDENTES, PROBABILIDADES, NIVELES, TONO_ESTADO_INCIDENTE, TONO_NIVEL, nivelMatriz } from "../../_datos/ejemplo";

// Vista previa con datos de ejemplo. Requiere incidentes · consultar (HU-05).
export default async function DetalleIncidente({ params }: { params: Promise<{ id: string }> }) {
  if (await paginaDenegada(await sesionActual(), "incidentes", "consultar")) return <AccesoDenegado />;
  const { id } = await params;
  const inc = INCIDENTES.find((i) => i.id === id);
  if (!inc) notFound();
  const ev = inc.evaluacion;
  const nivel = ev ? nivelMatriz(ev.probabilidad, ev.impacto) : null;

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <Link className="volver" href="/panel/incidentes"><Icono nombre="izquierda" /> Incidentes</Link>
          <h1>
            {inc.tipo} <span className="id-titulo">{inc.id}</span>
            <span className="marca-ejemplo" title="Pantalla sin backend: muestra datos de ejemplo del mockup"><Icono nombre="info" /> Datos de ejemplo</span>
          </h1>
        </div>
        <div className="cabecera-acciones">
          <AccionPendiente icono="editar">Editar</AccionPendiente>
          <AccionPendiente clase="btn btn-primario" icono="documento">Generar reporte PDF</AccionPendiente>
        </div>
      </div>

      <div className="barra-estado">
        <span className={TONO_NIVEL[inc.severidad]} title="Severidad">{inc.severidad}</span>
        <span className={TONO_ESTADO_INCIDENTE[inc.estado] ?? "badge"}>{inc.estado}</span>
        <span className="barra-derecha gestion"><Icono nombre="reloj" /> Detectado el {inc.fecha} a las {inc.hora}</span>
      </div>

      <div className="detalle-arco">
        <div className="pila">
          <section className="tarjeta">
            <h2>Datos del incidente</h2>
            <dl className="ficha-rejilla">
              <div><dt>Origen</dt><dd>{inc.origen}</dd></div>
              <div><dt>Sistemas afectados</dt><dd>{inc.sistemas}</dd></div>
              <div><dt>RAT vinculados</dt><dd>{inc.rats.length ? inc.rats.map((r) => <Link key={r} className="enlace-id" href="/panel/rat">{r}</Link>) : "Sin RAT vinculado"}</dd></div>
              <div><dt>Alcance estimado</dt><dd>{inc.alcance}</dd></div>
              <div><dt>Punto de contacto</dt><dd className="valor-largo">{inc.contacto}</dd></div>
              <div><dt>Fecha y hora de detección</dt><dd className="numero">{inc.fecha} · {inc.hora}</dd></div>
            </dl>
            <h3 className="subtitulo">Descripción</h3>
            <p className="texto-solicitud">{inc.descripcion}</p>
            <h3 className="subtitulo">Medidas inmediatas</h3>
            <p className="texto-solicitud">{inc.medidas}</p>
          </section>

          <section className="tarjeta">
            <h2>Evaluación de impacto</h2>
            {ev && nivel ? (
              <>
                <dl className="ficha-rejilla">
                  <div><dt>Tipología de datos afectados</dt><dd>{ev.tipologia}</dd></div>
                  <div><dt>Categoría más sensible</dt><dd>{ev.categoria}</dd></div>
                  <div><dt>Probabilidad</dt><dd>{PROBABILIDADES[NIVELES.indexOf(ev.probabilidad)]}</dd></div>
                  <div><dt>Impacto</dt><dd>{ev.impacto}</dd></div>
                  <div><dt>Nivel de riesgo calculado</dt><dd><span className={TONO_NIVEL[nivel]}>{nivel}</span></dd></div>
                  <div><dt>Fecha de evaluación</dt><dd className="numero">{ev.fecha}</dd></div>
                </dl>
                <h3 className="subtitulo">Fundamento de la decisión</h3>
                <p className="texto-solicitud">{ev.fundamento}</p>
                <div className="acciones">
                  <AccionPendiente clase="btn btn-primario" icono="guardar">Guardar evaluación</AccionPendiente>
                  <AccionPendiente>Ajustar nivel con justificación</AccionPendiente>
                </div>
              </>
            ) : (
              <div className="vacio vacio-compacto">
                <Icono nombre="balanza" />
                <p>Este incidente aún no tiene evaluación de impacto.</p>
                <AccionPendiente clase="btn btn-primario">Evaluar incidente</AccionPendiente>
              </div>
            )}
          </section>
        </div>

        <div className="pila">
          <section className="tarjeta">
            <h2>Matriz de riesgo</h2>
            <p className="muted">La propuesta del sistema puede ajustarse dejando justificación.</p>
            <MatrizRiesgo probabilidad={ev?.probabilidad ?? "Medio"} impacto={ev?.impacto ?? inc.severidad} />
          </section>

          <section className="tarjeta">
            <h2>Decisión de notificación</h2>
            <p className="muted">APDP: Autoridad de Protección de Datos Personales</p>
            <fieldset className="opciones-decision">
              <legend className="sr-only">¿Corresponde notificar a la APDP?</legend>
              <label className="opcion">
                <input type="radio" name="notificar" defaultChecked={ev?.notificar === true} />
                <span>Sí, corresponde notificar</span>
              </label>
              <label className="opcion">
                <input type="radio" name="notificar" defaultChecked={ev?.notificar === false} />
                <span>No corresponde notificar</span>
              </label>
            </fieldset>
            <div className="campo">
              <label htmlFor="fundamento">Fundamento</label>
              <textarea id="fundamento" rows={3} defaultValue={ev?.fundamento ?? ""} placeholder="Explica por qué corresponde o no notificar." />
            </div>
            <p className="aviso"><Icono nombre="info" /> La APDP aún no está operativa. Genera el PDF y regístralo para entrega por correo mientras se habilita el canal.</p>
            <AccionPendiente clase="btn btn-primario btn-bloque">Generar reporte de alto riesgo</AccionPendiente>
            {ev?.reporte && <p className="nota-pie centrado">{ev.reporte}</p>}
          </section>
        </div>
      </div>
    </>
  );
}
