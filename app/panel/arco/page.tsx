import { CabeceraSeccion } from "../_components/cabecera-seccion";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { buscarSolicitudesArco } from "@/modules/arco/consultas";
import { aFiltrosBandeja, parsearFiltrosArco, serializarBusqueda } from "@/modules/arco/busqueda";
import { enUrlParams } from "../_components/params";
import { BandejaArco } from "./_components/bandeja-arco";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-09, HU-14 y HU-35: bandeja ARCO+. La primera página llega renderizada desde el servidor.
// La URL solo lleva filtros sin datos personales (?estado, ?tipo, ?plazo=por_vencer|vencida, ?desde, ?hasta).
// La palabra clave (caso, nombre o correo) no se lee de la URL: se busca por POST desde la bandeja.
// Un valor de URL fuera de rango se ignora (la lista muestra sin ese filtro).
export default async function ListaArco({ searchParams }: Props) {
  if (await paginaDenegada(await sesionActual(), "arco", "consultar")) return <AccesoDenegado />;
  const ahora = new Date();
  const sp = enUrlParams(await searchParams);
  sp.delete("q");
  const { valor } = parsearFiltrosArco(sp);
  const inicial = serializarBusqueda(await buscarSolicitudesArco(prisma, valor, ahora), ahora);

  return (
    <>
      <CabeceraSeccion
        icono="bandeja"
        titulo="Solicitudes ARCO+"
        descripcion="Solicitudes de derechos de los titulares, con su estado y plazo legal de respuesta."
      />
      <BandejaArco inicial={inicial} filtrosIniciales={aFiltrosBandeja(valor)} />
    </>
  );
}
