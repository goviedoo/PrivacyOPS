import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { FormularioRat } from "../_components/formulario-rat";

export default async function NuevoRat() {
  if (await paginaDenegada(await sesionActual(), "rat", "gestionar")) return <AccesoDenegado />;
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/rat">← Registro de tratamientos</Link></span>
          <h1>Nuevo RAT</h1>
          <p className="muted">Completa los cinco pasos. Puedes guardar como borrador y continuar después.</p>
        </div>
      </div>
      <FormularioRat catalogos={await cargarCatalogos(prisma)} />
    </>
  );
}
