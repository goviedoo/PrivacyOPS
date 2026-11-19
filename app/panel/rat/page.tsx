import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { listarRat } from "@/modules/rat/service";
import { Icono, type NombreIcono } from "../../_components/iconos";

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
  const cuenta = (f: (r: (typeof rats)[number]) => boolean) => rats.filter(f).length;
  const indicadores: { etiqueta: string; valor: number; icono: NombreIcono; tono: string }[] = [
    { etiqueta: "Borradores", valor: cuenta((r) => r.estado_registro === "Borrador"), icono: "editar", tono: "" },
    { etiqueta: "En revisión", valor: cuenta((r) => r.estado_registro === "En revisión (sin validar)"), icono: "reloj", tono: "info" },
    { etiqueta: "Validados", valor: cuenta((r) => r.estado_registro === "Validado"), icono: "check", tono: "exito" },
    { etiqueta: "Revisión vencida", valor: cuenta((r) => r.estadoRevision === "VENCIDA"), icono: "alerta", tono: "peligro" },
  ];
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Cumplimiento · Ley 21.719</span>
          <h1>Registro de tratamientos (RAT)</h1>
          <p className="muted">Inventario de las actividades de tratamiento de datos personales de la organización.</p>
        </div>
        <Link className="btn btn-primario" href="/panel/rat/nuevo"><Icono nombre="mas" /> Nuevo RAT</Link>
      </div>

      <div className="indicadores">
        {indicadores.map((x) => (
          <div key={x.etiqueta} className="indicador">
            <div className={`indicador-icono ${x.tono}`}><Icono nombre={x.icono} /></div>
            <div>
              <div className="indicador-valor">{x.valor}</div>
              <div className="indicador-etiqueta">{x.etiqueta}</div>
            </div>
          </div>
        ))}
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Tratamientos registrados</h2>
            <p className="muted">{rats.length} actividades de tratamiento</p>
          </div>
        </div>
        {rats.length === 0 ? (
          <div className="vacio">
            <Icono nombre="documento" />
            <p>Aún no hay tratamientos registrados. Crea el primero con «Nuevo RAT».</p>
          </div>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Actividad</th>
                  <th>Estado</th>
                  <th>Revisión</th>
                  <th aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {rats.map((r) => (
                  <tr key={r.tratamiento_id}>
                    <td className="id">
                      <Link href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id}</Link>
                    </td>
                    <td className="actividad">{r.actividad_tratamiento}</td>
                    <td><span className={ESTADO[r.estado_registro]?.[1] ?? "badge"}>{ESTADO[r.estado_registro]?.[0] ?? r.estado_registro}</span></td>
                    <td><span className={REVISION[r.estadoRevision]?.[1] ?? "badge"}>{REVISION[r.estadoRevision]?.[0] ?? r.estadoRevision}</span></td>
                    <td className="chevron">
                      <Link href={`/panel/rat/${r.tratamiento_id}`} aria-label={`Abrir ${r.tratamiento_id}`}><Icono nombre="derecha" /></Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
