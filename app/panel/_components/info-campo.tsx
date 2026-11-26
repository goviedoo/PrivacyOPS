import type { AyudaCampo } from "../rat/_components/ayuda-campos";

// Icono "?" en la esquina superior derecha de un campo. La descripción aparece al pasar el mouse o al enfocar el botón
// con teclado (o tocarlo en móvil). Solo CSS: sin estado ni JS, así no re-renderiza el formulario.
export function InfoCampo({ id, etiqueta, ayuda }: { id: string; etiqueta: string; ayuda: AyudaCampo }) {
  const idTip = `${id}-info`;
  return (
    <span className="info-campo">
      <button type="button" className="info-campo-boton" aria-label={`Ayuda: ${etiqueta}`} aria-describedby={idTip}>
        ?
      </button>
      <span id={idTip} role="tooltip" className="info-campo-globo">
        <strong className="info-campo-titulo">{etiqueta}</strong>
        <span className="info-campo-texto">{ayuda.que}</span>
        <span className="info-campo-seccion">Qué escribir</span>
        <span className="info-campo-texto">{ayuda.como}</span>
        {ayuda.ley && (
          <span className="info-campo-ley">
            <span>Ley 21.719</span> {ayuda.ley}
          </span>
        )}
      </span>
    </span>
  );
}
