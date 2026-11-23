import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listarSolicitudesArco } from "@/modules/arco/consultas";
import { Icono } from "../../_components/iconos";
import { ESTADO_ARCO, TONO_ESTADO_ARCO, formatoFecha, textoPlazo, tonoPlazo } from "./_components/formato";

export default async function ListaArco() {
  const ahora = new Date();
  const solicitudes = await listarSolicitudesArco(prisma, ahora);
  const vencidas = solicitudes.filter((s) => s.plazo_vencido).length;

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <h1>Solicitudes ARCO+</h1>
          <p className="muted">Solicitudes de derechos de los titulares. Plazo máximo de respuesta: 30 días corridos.</p>
        </div>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Cola de solicitudes</h2>
            <p className="muted">
              {solicitudes.length} {solicitudes.length === 1 ? "solicitud" : "solicitudes"}
              {vencidas > 0 && <> · <strong className="texto-peligro">{vencidas} con plazo vencido</strong></>}
            </p>
          </div>
        </div>
        {solicitudes.length === 0 ? (
          <div className="vacio">
            <Icono nombre="bandeja" />
            <p>No hay solicitudes ARCO registradas. Aparecerán aquí cuando un titular envíe una.</p>
          </div>
        ) : (
          <>
            <p className="muted pista-scroll">Desliza la tabla horizontalmente para ver todas las columnas.</p>
            <div className="tabla-contenedor">
              <table className="tabla">
                <thead>
                  <tr>
                    <th>Caso</th>
                    <th>Derecho</th>
                    <th>Estado</th>
                    <th>Recibida</th>
                    <th>Plazo</th>
                    <th>Gestión</th>
                    <th aria-label="Abrir" />
                  </tr>
                </thead>
                <tbody>
                  {solicitudes.map((s) => {
                    const cerrada = s.estado_arco_id === "CERRADA";
                    return (
                      <tr key={s.solicitud_arco_id}>
                        <td className="id">
                          <Link href={`/panel/arco/${s.solicitud_arco_id}`}>{s.numero_caso}</Link>
                        </td>
                        <td className="actividad">{s.soli_tipo}</td>
                        <td>
                          <span className={TONO_ESTADO_ARCO[s.estado_arco_id] ?? "badge"}>{ESTADO_ARCO[s.estado_arco_id] ?? s.estado_arco_id}</span>
                        </td>
                        <td className="numero">{formatoFecha(s.fecha_hora_creacion)}</td>
                        <td>
                          <span className={tonoPlazo(s.fecha_hora_limite, s.plazo_vencido, ahora, cerrada)}>
                            {textoPlazo(s.fecha_hora_limite, s.plazo_vencido, ahora, cerrada)}
                          </span>
                        </td>
                        <td>
                          {s.activo ? (
                            <span className="gestion gestion-tomada"><Icono nombre="candado" /> En gestión</span>
                          ) : (
                            <span className="gestion">Disponible</span>
                          )}
                        </td>
                        <td className="chevron">
                          <Link href={`/panel/arco/${s.solicitud_arco_id}`} aria-label={`Abrir solicitud ${s.numero_caso}`}><Icono nombre="derecha" /></Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </>
  );
}
