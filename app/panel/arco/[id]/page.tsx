import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { listarOperativosAsignables, obtenerSolicitudArco } from "@/modules/arco/consultas";
import { correPlazo, siguientesEstados } from "@/modules/arco/estados";
import { AccionActivo } from "../_components/accion-activo";
import { ActualizarDetalle } from "../_components/actualizar-detalle";
import { AsignarResponsable } from "../_components/asignar-responsable";
import { CambiarEstado } from "../_components/cambiar-estado";
import { ESTADO_ARCO, TONO_ESTADO_ARCO, formatoRut } from "../_components/formato";
import { fechaCorta } from "../../_components/fecha";
import { PlazoBadge } from "../../_components/insignias";

// Pasos del flujo (mockup, pág. 8). Rechazada se muestra aparte porque ramifica desde la revisión.
// El nombre de cada paso sale de ESTADO_ARCO, el mismo que usan la lista y el encabezado.
const PASOS = ["RECIBIDA", "EN_PROCESO", "RESPONDIDA", "CERRADA"].map((id) => ({ id, texto: ESTADO_ARCO[id] }));

function pasoActual(estado: string): number {
  if (estado === "CERRADA") return PASOS.length; // Cerrada: todos los pasos quedan completados.
  const i = PASOS.findIndex((p) => p.id === estado);
  return i === -1 ? 1 : i; // Rechazada: la revisión ya se hizo; el paso activo es "Rechazada" (fila aparte).
}

// Clase visual de cada paso. Rechazada puede venir de Recibida (sin revisión) o de En revisión: "En revisión"
// sólo está hecho si la solicitud pasó por EN_PROCESO; Respondida nunca ocurre en Rechazada (pendiente).
function claseDePaso(
  i: number,
  actual: number,
  estado: string,
  revisionHecha: boolean,
): "hecho" | "actual" | "pendiente" {
  if (estado === "RECHAZADA") {
    if (i === 0) return "hecho";
    if (i === 1 && revisionHecha) return "hecho";
    return "pendiente";
  }
  return i < actual ? "hecho" : i === actual ? "actual" : "pendiente";
}

export default async function DetalleArco({ params }: { params: Promise<{ id: string }> }) {
  const ahora = new Date();
  const { id } = await params;
  const sesion = await sesionActual();
  if (await paginaDenegada(sesion, "arco", "consultar")) return <AccesoDenegado />;
  const s = await obtenerSolicitudArco(prisma, id, ahora);
  if (!s) notFound();

  const siguientes = [...siguientesEstados(s.estado_arco_id)];
  const actual = pasoActual(s.estado_arco_id);
  const puedeGestionar = puede(sesion?.rol ?? "", "arco", "gestionar");
  const tomadaPorMi = s.activo && s.usuario_activo_id === sesion?.usuarioId;
  const etiquetaEstado = ESTADO_ARCO[s.estado_arco_id] ?? s.estado_arco_id;
  const terminada = siguientes.length === 0;
  const puedeAsignar = (sesion?.rol === "DPO" || sesion?.rol === "SUPERADMIN") && !terminada;
  const operativos = puedeAsignar ? await listarOperativosAsignables(prisma) : [];
  const asignadaA = sesion?.rol === "OPERATIVO" && s.responsable && s.responsable.usuario_id !== sesion.usuarioId ? s.responsable.nombre : null;

  return (
    <>
      <h1>{s.numero_caso} · {s.titulares.nombre_completo}</h1>
      <ActualizarDetalle solicitudId={s.solicitud_arco_id} activo={s.activo} tomadaPorMi={tomadaPorMi} estado={s.estado_arco_id} responsableId={s.responsable?.usuario_id ?? null} />
      <div className="encabezado-arco">
        <Link className="btn btn-pill" href="/panel/arco">← Volver</Link>
        <span className="badge badge-info">{s.soli_tipo}</span>
        <span className={TONO_ESTADO_ARCO[s.estado_arco_id] ?? "badge"}>{etiquetaEstado}</span>
        <PlazoBadge limite={s.fecha_hora_limite} vencido={s.plazo_vencido} ahora={ahora} cerrada={!correPlazo(s.estado_arco_id)} porVencer={s.plazo_por_vencer} />
      </div>

      <div className="detalle-arco">
        <section className="tarjeta">
          <h2>Detalle de la solicitud</h2>
          <dl className="ficha ficha-amplia">
            <dt>N.º de caso</dt><dd>{s.numero_caso}</dd>
            <dt>Tipo de derecho</dt><dd>{s.soli_tipo}</dd>
            <dt>Titular</dt><dd>{s.titulares.nombre_completo}</dd>
            <dt>RUT</dt><dd>{formatoRut(s.titulares.rut)}</dd>
            <dt>Correo electrónico</dt><dd className="valor-largo">{s.correo_titular}</dd>
            <dt>Fecha de recepción</dt><dd>{fechaCorta(s.fecha_hora_creacion)}</dd>
            <dt>Fecha límite</dt><dd>{fechaCorta(s.fecha_hora_limite)}</dd>
            <dt>Estado actual</dt><dd>{etiquetaEstado}</dd>
          </dl>
          <h3 className="subtitulo">Descripción</h3>
          <p className="texto-solicitud">{s.descripcion}</p>
          {s.justificativo && (
            <>
              <h3 className="subtitulo">Evaluación y respuesta</h3>
              <p className="texto-solicitud">{s.justificativo}</p>
            </>
          )}
        </section>

        <section className="tarjeta">
          <h2>Flujo de la solicitud</h2>
          <ol className="flujo">
            {PASOS.map((p, i) => {
              const clase = claseDePaso(i, actual, s.estado_arco_id, s.paso_revision_hecho);
              return (
                <li key={p.id} className={`paso-flujo ${clase}`} aria-current={clase === "actual" ? "step" : undefined}>
                  <span className="punto" aria-hidden="true" />
                  <span className="paso-texto">
                    <strong>{p.texto}</strong>
                    <span className="muted">{clase === "pendiente" ? "Pendiente" : clase === "hecho" ? "Completado" : "En curso"}</span>
                  </span>
                </li>
              );
            })}
            {s.estado_arco_id === "RECHAZADA" && (
              <li className="paso-flujo actual"><span className="punto" aria-hidden="true" /><span className="paso-texto"><strong>{ESTADO_ARCO.RECHAZADA}</strong><span className="muted">Pendiente de cierre</span></span></li>
            )}
          </ol>

          <div className="bloque-estado">
            <h3 className="subtitulo">Gestión</h3>
            <p>
              {s.responsable ? <>Responsable asignado: <strong>{s.responsable.nombre}</strong></> : <span className="muted">Sin responsable asignado</span>}
            </p>
            {puedeAsignar && <AsignarResponsable solicitudId={s.solicitud_arco_id} responsable={s.responsable} operativos={operativos} />}
            <AccionActivo
              solicitudId={s.solicitud_arco_id}
              activo={s.activo}
              tomadaPorMi={tomadaPorMi}
              puedeGestionar={puedeGestionar}
              terminada={terminada}
              etiquetaEstado={etiquetaEstado}
              asignadaA={asignadaA}
            />
            {tomadaPorMi && puedeGestionar && siguientes.length > 0 && (
              <>
                <h3 className="subtitulo">Acciones disponibles</h3>
                <CambiarEstado solicitudId={s.solicitud_arco_id} estadoActual={s.estado_arco_id} siguientes={siguientes} />
              </>
            )}
          </div>
        </section>
      </div>
    </>
  );
}
