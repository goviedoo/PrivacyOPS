import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { FormularioRat } from "../_components/formulario-rat";

export default async function NuevoRat() {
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
