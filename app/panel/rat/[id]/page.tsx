import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { obtenerRat } from "@/modules/rat/service";
import { Icono } from "../../../_components/iconos";
import { FormularioRat } from "../_components/formulario-rat";

export default async function DetalleRat({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const [rat, catalogos] = await Promise.all([obtenerRat(prisma, id), cargarCatalogos(prisma)]);
  if (!rat) notFound();
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <Link className="volver" href="/panel/rat"><Icono nombre="izquierda" /> Registro de tratamientos</Link>
          <h1>{rat.actividad_tratamiento} <span className="id-titulo">{rat.tratamiento_id}</span></h1>
        </div>
      </div>
      <FormularioRat catalogos={catalogos} rat={rat} />
    </>
  );
}
