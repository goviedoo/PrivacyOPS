import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { Icono } from "../../../_components/iconos";
import { FormularioRat } from "../_components/formulario-rat";

export default async function NuevoRat() {
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <Link className="volver" href="/panel/rat"><Icono nombre="izquierda" /> Registro de tratamientos</Link>
          <h1>Nuevo RAT</h1>
          <p className="muted">Completa los cinco pasos. Puedes guardar como borrador y continuar después.</p>
        </div>
      </div>
      <FormularioRat catalogos={await cargarCatalogos(prisma)} />
    </>
  );
}
