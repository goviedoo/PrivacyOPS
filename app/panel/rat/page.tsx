import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { listarRat } from "@/modules/rat/service";
import { ESTADO } from "@/modules/rat/dominios";
import { Icono } from "../../_components/iconos";
import { Indicador } from "../_components/indicador";
import { EstadoVacio } from "../_components/estado";
import { EstadoRatBadge } from "../_components/insignias";

const REVISION: Record<string, [string, string]> = {
  VIGENTE: ["Vigente", "badge badge-exito"],
  VENCIDA: ["Vencida", "badge badge-peligro"],
  SIN_FECHA: ["Sin fecha", "badge"],
};

export default async function ListaRat() {
  if (await paginaDenegada(await sesionActual(), "rat", "gestionar")) return <AccesoDenegado />;
  const rats = await listarRat(prisma);
  const cuenta = (f: (r: (typeof rats)[number]) => boolean) => rats.filter(f).length;
  const indicadores = [
    { etiqueta: "Borradores", valor: cuenta((r) => r.estado_registro === ESTADO.BORRADOR), icono: "editar" as const, tono: "" as const },
    { etiqueta: "En revisión", valor: cuenta((r) => r.estado_registro === ESTADO.EN_REVISION), icono: "reloj" as const, tono: "info" as const },
    { etiqueta: "Validados", valor: cuenta((r) => r.estado_registro === ESTADO.VALIDADO), icono: "check" as const, tono: "exito" as const },
    { etiqueta: "Revisión vencida", valor: cuenta((r) => r.estadoRevision === "VENCIDA"), icono: "alerta" as const, tono: "peligro" as const },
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
          <Indicador key={x.etiqueta} etiqueta={x.etiqueta} valor={x.valor} icono={x.icono} tono={x.tono} />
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
          <EstadoVacio icono="documento">Aún no hay tratamientos registrados. Crea el primero con «Nuevo RAT».</EstadoVacio>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla">
              <thead>
                <tr>
                  <th scope="col">ID</th>
                  <th scope="col">Actividad</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Revisión</th>
                  <th scope="col" aria-label="Abrir" />
                </tr>
              </thead>
              <tbody>
                {rats.map((r) => (
                  <tr key={r.tratamiento_id}>
                    <td className="id">
                      <Link href={`/panel/rat/${r.tratamiento_id}`}>{r.tratamiento_id}</Link>
                    </td>
                    <td className="actividad">{r.actividad_tratamiento}</td>
                    <td><EstadoRatBadge estado={r.estado_registro} /></td>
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
