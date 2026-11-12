import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listarRat } from "@/modules/rat/service";

const ESTADO: Record<string, [string, string]> = {
  "Borrador": ["Borrador", "badge"],
  "En revisión (sin validar)": ["En revisión", "badge badge-info"],
  "Validado": ["Validado", "badge badge-exito"],
  "Dado de baja": ["Dado de baja", "badge"],
};
const REVISION: Record<string, [string, string]> = {
  VIGENTE: ["Vigente", "badge badge-exito"],
  VENCIDA: ["Vencida", "badge badge-peligro"],
  SIN_FECHA: ["Sin fecha", "badge"],
};

export default async function ListaRat() {
  const rats = await listarRat(prisma);
  return (
    <>
      <h1>Registro de tratamientos (RAT)</h1>
      <section className="tarjeta">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Tratamientos registrados</h2>
            <p className="muted">{rats.length} actividades de tratamiento</p>
          </div>
          <Link className="btn btn-primario" href="/panel/rat/nuevo">Nuevo RAT</Link>
        </div>
        <table className="tabla">
          <thead>
            <tr>
              <th>ID</th>
              <th>Actividad</th>
              <th>Estado</th>
              <th>Revisión</th>
            </tr>
          </thead>
          <tbody>
            {rats.map((r) => (
              <tr key={r.tratamiento_id}>
                <td>
                  <Link href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id}</Link>
                </td>
                <td>{r.actividad_tratamiento}</td>
                <td><span className={ESTADO[r.estado_registro]?.[1] ?? "badge"}>{ESTADO[r.estado_registro]?.[0] ?? r.estado_registro}</span></td>
                <td><span className={REVISION[r.estadoRevision]?.[1] ?? "badge"}>{REVISION[r.estadoRevision]?.[0] ?? r.estadoRevision}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
