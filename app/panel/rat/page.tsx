import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listarRat } from "@/modules/rat/service";

const ESTADO: Record<string, [string, string]> = {
  BORRADOR: ["Borrador", "badge"],
  EN_REVISION: ["En revisión", "badge badge-info"],
  APROBADO: ["Aprobado", "badge badge-exito"],
  DESACTIVADO: ["Desactivado", "badge"],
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
              <tr key={r.id}>
                <td>
                  <Link href={`/panel/rat/${r.id}`}>{r.id}</Link>
                </td>
                <td>{r.actividad}</td>
                <td><span className={ESTADO[r.estadoRegistro]?.[1] ?? "badge"}>{ESTADO[r.estadoRegistro]?.[0] ?? r.estadoRegistro}</span></td>
                <td><span className={REVISION[r.estadoRevision]?.[1] ?? "badge"}>{REVISION[r.estadoRevision]?.[0] ?? r.estadoRevision}</span></td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}
