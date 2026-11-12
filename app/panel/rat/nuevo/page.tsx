import { prisma } from "@/lib/prisma";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { FormularioRat } from "../_components/formulario-rat";

export default async function NuevoRat() {
  return (
    <>
      <h1>Nuevo RAT</h1>
      <FormularioRat catalogos={await cargarCatalogos(prisma)} />
    </>
  );
}
