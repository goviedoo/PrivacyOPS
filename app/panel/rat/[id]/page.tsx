import Link from "next/link";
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
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/rat">← Registro de tratamientos</Link> · {rat.tratamiento_id}</span>
          <h1>{rat.actividad_tratamiento}</h1>
        </div>
      </div>
      <FormularioRat catalogos={catalogos} rat={rat} />
    </>
  );
}
