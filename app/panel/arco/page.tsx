import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listarSolicitudesArco } from "@/modules/arco/consultas";
import { ESTADO_ARCO, formatoFecha, textoPlazo } from "./_components/formato";

export default async function ListaArco() {
  const ahora = new Date();
  const solicitudes = await listarSolicitudesArco(prisma, ahora);
  const vencidas = solicitudes.filter((s) => s.plazo_vencido).length;

  return (
    <>
      <h1>Solicitudes ARCO+</h1>
      <section className="tarjeta">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Cola de solicitudes</h2>
            <p className="muted">
              {solicitudes.length} solicitudes{vencidas > 0 && ` · ${vencidas} con plazo vencido`}
            </p>
          </div>
        </div>
        {solicitudes.length === 0 ? (
          <p className="muted">No hay solicitudes ARCO registradas.</p>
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
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {solicitudes.map((s) => (
                <tr key={s.solicitud_arco_id}>
                  <td>
                    <Link href={`/panel/arco/${s.solicitud_arco_id}`}>{s.numero_caso}</Link>
                  </td>
                  <td>{s.soli_tipo}</td>
                  <td><span className="badge">{ESTADO_ARCO[s.estado_arco_id] ?? s.estado_arco_id}</span></td>
                  <td>{formatoFecha(s.fecha_hora_creacion)}</td>
                  <td>
                    <span className={s.estado_arco_id === "CERRADA" ? "badge" : s.plazo_vencido ? "badge badge-peligro" : "badge badge-exito"}>
                      {textoPlazo(s.fecha_hora_limite, s.plazo_vencido, ahora, s.estado_arco_id === "CERRADA")}
                    </span>
                  </td>
                  <td>
                    {s.activo ? <span className="badge badge-info">En gestión</span> : <span className="muted">Disponible</span>}
                  </td>
                  <td>
                    <Link className="btn btn-pill" href={`/panel/arco/${s.solicitud_arco_id}`} aria-label={`Ver solicitud ${s.numero_caso}`}>Ver</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
          </>
        )}
      </section>
    </>
  );
}
