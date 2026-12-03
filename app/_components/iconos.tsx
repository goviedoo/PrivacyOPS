// Iconos Font Awesome 6 (estilo sólido, versión gratuita), vía react-icons. Heredan el color con currentColor.
// Alternativa acordada si no convencen: Bootstrap Icons (react-icons/bs), cambiando solo este mapa.
import type { IconType } from "react-icons";
import {
  FaBolt, FaChartLine, FaChevronLeft, FaChevronRight, FaCircleCheck, FaCircleInfo, FaClock, FaClockRotateLeft,
  FaDownload, FaEnvelope, FaFileLines, FaFloppyDisk, FaHouse, FaInbox, FaLock, FaMagnifyingGlass, FaPen, FaPlus,
  FaRightFromBracket, FaScaleBalanced, FaShieldHalved, FaTriangleExclamation, FaUsers, FaWrench,
} from "react-icons/fa6";

const ICONOS = {
  inicio: FaHouse,
  bandeja: FaInbox,
  alerta: FaTriangleExclamation,
  herramienta: FaWrench,
  grafico: FaChartLine,
  usuarios: FaUsers,
  historial: FaClockRotateLeft,
  documento: FaFileLines,
  salir: FaRightFromBracket,
  mas: FaPlus,
  derecha: FaChevronRight,
  izquierda: FaChevronLeft,
  candado: FaLock,
  check: FaCircleCheck,
  reloj: FaClock,
  editar: FaPen,
  balanza: FaScaleBalanced,
  buscar: FaMagnifyingGlass,
  descargar: FaDownload,
  correo: FaEnvelope,
  escudo: FaShieldHalved,
  rayo: FaBolt,
  info: FaCircleInfo,
  guardar: FaFloppyDisk,
} satisfies Record<string, IconType>;

export type NombreIcono = keyof typeof ICONOS;

export function Icono({ nombre, className = "icono" }: { nombre: NombreIcono; className?: string }) {
  const Componente = ICONOS[nombre];
  return <Componente className={className} aria-hidden="true" />;
}

export function Logo() {
  return (
    <div className="marca-logo" aria-hidden="true">
      {/* Isotipo DataLexIA (monograma "DA"); el nombre lo da el texto que acompaña al logo. */}
      <img src="/marca/datalexia-isotipo.png" alt="" width={28} height={28} />
    </div>
  );
}
