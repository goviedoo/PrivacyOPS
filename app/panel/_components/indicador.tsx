import Link from "next/link";
import { Icono, type NombreIcono } from "../../_components/iconos";

// Tarjeta de indicador (cifra + etiqueta). Con href navega al módulo; pronto: módulo sin cifras en el MVP (HU-33 criterio 1).
type Props = {
  etiqueta: string;
  icono: NombreIcono;
  valor?: number;
  detalle?: string;
  tono?: "" | "info" | "exito" | "peligro";
  href?: string;
  pronto?: boolean;
};

export function Indicador({ etiqueta, icono, valor, detalle, tono = "", href, pronto = false }: Props) {
  const contenido = (
    <>
      <div className={`indicador-icono ${tono}`}><Icono nombre={icono} /></div>
      <div>
        <div className="indicador-valor">{pronto ? "—" : valor}</div>
        <div className="indicador-etiqueta">{etiqueta}</div>
        {detalle && <div className="indicador-detalle">{detalle}</div>}
        {pronto && <span className="badge sin-punto">Próximamente</span>}
      </div>
    </>
  );
  if (href) return <Link className="indicador" href={href}>{contenido}</Link>;
  return <div className={pronto ? "indicador indicador-pronto" : "indicador"}>{contenido}</div>;
}
