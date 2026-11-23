import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { listarSolicitudesArco } from "@/modules/arco/consultas";
import { ESTADO_ARCO } from "./_components/formato";
import { fechaCorta } from "../_components/fecha";
import { EstadoVacio } from "../_components/estado";
import { PlazoBadge } from "../_components/insignias";

export default async function ListaArco() {
  if (await paginaDenegada(await sesionActual(), "arco", "consultar")) return <AccesoDenegado />;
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
          <EstadoVacio icono="bandeja">No hay solicitudes ARCO registradas.</EstadoVacio>
        ) : (
          <>
          <p className="muted pista-scroll">Desliza la tabla horizontalmente para ver todas las columnas.</p>
          <div className="tabla-contenedor">
          <table className="tabla">
            <thead>
              <tr>
                <th scope="col">Caso</th>
                <th scope="col">Derecho</th>
                <th scope="col">Estado</th>
                <th scope="col">Recibida</th>
                <th scope="col">Plazo</th>
                <th scope="col">Gestión</th>
                <th scope="col">Acciones</th>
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
                  <td>{fechaCorta(s.fecha_hora_creacion)}</td>
                  <td>
                    <PlazoBadge limite={s.fecha_hora_limite} vencido={s.plazo_vencido} ahora={ahora} cerrada={s.estado_arco_id === "CERRADA"} />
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
