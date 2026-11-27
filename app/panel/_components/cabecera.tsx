import type { ReactNode } from "react";
import { Icono, type NombreIcono } from "../../_components/iconos";
import { CabeceraSeccion } from "./cabecera-seccion";

// Cabecera de las pantallas en vista previa: la cabecera común de sección, con la marca de datos de ejemplo.
export function CabeceraVistaPrevia({ titulo, descripcion, acciones, icono }: { titulo: ReactNode; descripcion?: ReactNode; acciones?: ReactNode; icono: NombreIcono }) {
  return (
    <CabeceraSeccion
      icono={icono}
      titulo={titulo}
      descripcion={descripcion}
      acciones={acciones}
      marca={
        <span className="marca-ejemplo" title="Pantalla sin backend: muestra datos de ejemplo del mockup">
          <Icono nombre="info" /> Datos de ejemplo
        </span>
      }
    />
  );
}
