import type { Cambios } from "@/modules/auditoria/cambios";

// Diferencias de una fila de auditoría (HU-34): "Campo | Antes | Después". El antes va tachado en rojo suave y el
// después en verde; un valor vacío se muestra como "—". Motivo o justificativo van como nota bajo la tabla.
// Rejilla con roles de tabla (no <table>): vive dentro de celdas de .tabla-apilable, cuyos estilos de td la romperían.
function Valor({ texto, clase }: { texto: string; clase: string }) {
  if (texto) return <span className={clase}>{texto}</span>;
  return (
    <span className="cambio-vacio">
      <span aria-hidden="true">—</span>
      <span className="sr-only">Sin valor</span>
    </span>
  );
}

export function DetalleCambios({ cambios }: { cambios: Cambios }) {
  if (cambios.tipo === "texto") {
    return (
      <div className="detalle-cambios">
        <dl className="cambios-texto">
          {cambios.antes && (
            <div><dt>Antes</dt><dd><Valor texto={cambios.antes} clase="cambio-antes" /></dd></div>
          )}
          {cambios.despues && (
            <div><dt>Después</dt><dd><Valor texto={cambios.despues} clase="cambio-despues" /></dd></div>
          )}
        </dl>
      </div>
    );
  }
  return (
    <div className="detalle-cambios">
      {cambios.filas.length > 0 && (
        <div className="cambios-tabla" role="table" aria-label="Campos modificados">
          <div className="cambios-fila cambios-encabezado" role="row">
            <span role="columnheader">Campo</span>
            <span role="columnheader">Antes</span>
            <span role="columnheader">Después</span>
          </div>
          {cambios.filas.map((f) => (
            <div className="cambios-fila" role="row" key={f.campo}>
              <span role="rowheader" className="cambio-campo" title={f.etiqueta === f.campo ? undefined : f.campo}>{f.etiqueta}</span>
              <span role="cell" data-label="Antes"><Valor texto={f.antes} clase="cambio-antes" /></span>
              <span role="cell" data-label="Después"><Valor texto={f.despues} clase="cambio-despues" /></span>
            </div>
          ))}
        </div>
      )}
      {cambios.notas.map((n) => (
        <p className="cambio-nota" key={n.campo}><strong>{n.etiqueta}:</strong> {n.texto}</p>
      ))}
    </div>
  );
}

// Disclosure nativo "Ver cambios" (sin JavaScript): solo se dibuja si la fila trae valores.
// contexto (acción y fecha) solo para lectores de pantalla: en una lista hay muchos "Ver cambios" iguales.
export function VerCambios({ cambios, contexto }: { cambios: Cambios | null; contexto: string }) {
  if (!cambios) return null;
  return (
    <details className="ver-cambios">
      <summary>Ver cambios <span className="sr-only">de {contexto}</span></summary>
      <DetalleCambios cambios={cambios} />
    </details>
  );
}
