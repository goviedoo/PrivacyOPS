import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { obtenerRat } from "@/modules/rat/service";
import { FormularioRat } from "../_components/formulario-rat";

export default async function DetalleRat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [rat, catalogos] = await Promise.all([obtenerRat(prisma, id), cargarCatalogos(prisma)]);
  if (!rat) notFound();
  return (
    <>
      <h1>{rat.tratamiento_id} · {rat.actividad_tratamiento}</h1>
      <FormularioRat catalogos={catalogos} rat={rat} />
    </>
  );
}
