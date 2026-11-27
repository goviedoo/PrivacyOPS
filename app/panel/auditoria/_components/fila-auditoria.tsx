"use client";

import { useId, useState, type MouseEvent, type ReactNode } from "react";
import { Icono } from "../../../_components/iconos";

// Fila de Auditoría que se expande hacia abajo: debajo de la fila aparece una franja a todo el ancho de la tabla
// con el detalle completo del registro. Se abre con el botón de flecha (al final de la fila) o haciendo clic en
// cualquier parte de la fila, salvo enlaces y botones. Las celdas y el detalle llegan ya dibujados desde el servidor.
export function FilaAuditoria({
  className,
  celdas,
  detalle,
  etiqueta,
  columnas,
}: {
  className?: string;
  celdas: ReactNode;
  detalle: ReactNode;
  etiqueta: string; // contexto para lectores de pantalla ("Inicio de sesión, 27/11/2026 · 01:47")
  columnas: number;
}) {
  const [abierta, setAbierta] = useState(false);
  const id = useId();
  const alternar = () => setAbierta((a) => !a);

  const clicEnFila = (e: MouseEvent<HTMLTableRowElement>) => {
    if ((e.target as HTMLElement).closest("a, button, input, select, textarea")) return;
    if (window.getSelection()?.toString()) return; // quien selecciona texto para copiarlo no quiere abrir la fila
    alternar();
  };

  return (
    <>
      <tr className={["fila-expandible", abierta && "abierta", className].filter(Boolean).join(" ")} onClick={clicEnFila}>
        {celdas}
        <td className="celda-accion celda-expandir">
          <button type="button" className="btn-expandir" aria-expanded={abierta} aria-controls={id} onClick={alternar}>
            <Icono nombre="derecha" />
            <span className="sr-only">{abierta ? "Ocultar" : "Ver"} detalle de {etiqueta}</span>
          </button>
        </td>
      </tr>
      <tr className={abierta ? "fila-detalle abierta" : "fila-detalle"} id={id}>
        <td colSpan={columnas}>
          <div className="fila-detalle-marco">
            <div className="fila-detalle-contenido" inert={!abierta}>
              {detalle}
            </div>
          </div>
        </td>
      </tr>
    </>
  );
}
