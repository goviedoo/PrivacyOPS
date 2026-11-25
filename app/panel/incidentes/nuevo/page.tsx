import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { opcionesIncidentes } from "@/modules/incidentes/service";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { FormularioIncidente } from "../_components/formulario-incidente";

// HU-24: registro de un incidente o ataque. Requiere incidentes · gestionar.
export default async function NuevoIncidente() {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "incidentes", "gestionar"))) return <AccesoDenegado />;
  const { rats } = await opcionesIncidentes(prisma);
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/incidentes">← Incidentes</Link></span>
          <h1>Nuevo incidente</h1>
          <p className="muted">Al guardar, el incidente recibe un ID y queda Abierto. La decisión de notificar a la APDP se toma en la evaluación.</p>
        </div>
      </div>
      <section className="tarjeta">
        <FormularioIncidente rats={rats} />
      </section>
    </>
  );
}
