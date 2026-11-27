import type { ReactNode } from "react";
import { Icono, type NombreIcono } from "../../_components/iconos";
import { OndasFondo } from "./ondas-fondo";

export type CifraCabecera = { etiqueta: string; valor: ReactNode; alerta?: boolean };

// Cabecera común de las secciones del panel (las del menú lateral): banda celeste con ondas interactivas, el icono
// de la sección (el mismo del menú), título, descripción y, opcionalmente, acciones o cifras. Una sola pieza para
// que todas las secciones se vean iguales.
export function CabeceraSeccion({
  titulo,
  descripcion,
  icono,
  acciones,
  cifras,
  marca,
}: {
  titulo: ReactNode;
  descripcion?: ReactNode;
  icono: NombreIcono;
  acciones?: ReactNode;
  cifras?: CifraCabecera[];
  marca?: ReactNode; // etiqueta junto al título (p. ej. "Datos de ejemplo")
}) {
  return (
    <header className="cabecera-seccion">
      <OndasFondo />
      <div className="cabecera-seccion-texto">
        <span className="cabecera-seccion-icono" aria-hidden="true"><Icono nombre={icono} /></span>
        <div>
          <h1>{titulo}{marca}</h1>
          {descripcion && <p>{descripcion}</p>}
        </div>
      </div>
      {cifras && cifras.length > 0 && (
        <dl className="cabecera-seccion-cifras">
          {cifras.map((c) => (
            <div key={c.etiqueta} className={c.alerta ? "con-alerta" : undefined}>
              <dt>{c.etiqueta}</dt>
              <dd>{c.valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {acciones && <div className="cabecera-seccion-acciones">{acciones}</div>}
    </header>
  );
}
