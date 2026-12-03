import Link from "next/link";

// Tarjeta de indicador (cifra + etiqueta; el tono se ve como franja de color a la izquierda). Con href navega al módulo; pronto: módulo sin cifras en el MVP (HU-33 criterio 1).
type Props = {
  etiqueta: string;
  valor?: number;
  detalle?: string;
  tono?: "" | "info" | "exito" | "peligro";
  href?: string;
  pronto?: boolean;
};

export function Indicador({ etiqueta, valor, detalle, tono = "", href, pronto = false }: Props) {
  const contenido = (
    <>
      <div>
        <div className="indicador-valor">{pronto ? "—" : valor}</div>
        <div className="indicador-etiqueta">{etiqueta}</div>
        {detalle && <div className="indicador-detalle">{detalle}</div>}
        {pronto && <span className="badge sin-punto">Próximamente</span>}
      </div>
    </>
  );
  const clase = `indicador${tono ? ` tono-${tono}` : ""}${pronto ? " indicador-pronto" : ""}`;
  if (href) return <Link className={clase} href={href}>{contenido}</Link>;
  return <div className={clase}>{contenido}</div>;
}
