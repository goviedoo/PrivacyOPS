import type { ReactNode } from "react";
import { Icono } from "../../_components/iconos";

// Cabecera de las pantallas en vista previa: título, descripción, acciones y la marca de datos de ejemplo.
export function CabeceraVistaPrevia({ titulo, descripcion, acciones }: { titulo: ReactNode; descripcion?: ReactNode; acciones?: ReactNode }) {
  return (
    <div className="cabecera-pagina">
      <div>
        <h1>
          {titulo}
          <span className="marca-ejemplo" title="Pantalla sin backend: muestra datos de ejemplo del mockup">
            <Icono nombre="info" /> Datos de ejemplo
          </span>
        </h1>
        {descripcion && <p className="muted">{descripcion}</p>}
      </div>
      {acciones && <div className="cabecera-acciones">{acciones}</div>}
    </div>
  );
}
