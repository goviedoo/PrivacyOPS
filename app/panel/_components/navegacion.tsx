"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { Icono, type NombreIcono } from "../../_components/iconos";

type Seccion = { ruta: string; n: string; icono: NombreIcono; miga: string };

// Secciones del panel agrupadas: ruta base, icono y texto de las migas.
const GRUPOS: { titulo?: string; secciones: Seccion[] }[] = [
  { secciones: [{ ruta: "/panel/inicio", n: "Inicio", icono: "inicio", miga: "Inicio" }] },
  {
    titulo: "Cumplimiento",
    secciones: [
      { ruta: "/panel/rat", n: "Registro de tratamientos", icono: "documento", miga: "Registro de tratamientos (RAT)" },
      { ruta: "/panel/arco", n: "Solicitudes ARCO+", icono: "bandeja", miga: "Solicitudes ARCO+" },
      { ruta: "/panel/incidentes", n: "Incidentes", icono: "alerta", miga: "Incidentes" },
      { ruta: "/panel/reportes", n: "Reportes de mitigación", icono: "herramienta", miga: "Reportes de mitigación" },
      { ruta: "/panel/riesgos", n: "Riesgos y KPIs", icono: "grafico", miga: "Riesgos y KPIs" },
    ],
  },
  {
    titulo: "Administración",
    secciones: [
      { ruta: "/panel/usuarios", n: "Usuarios y roles", icono: "usuarios", miga: "Usuarios y roles" },
      { ruta: "/panel/auditoria", n: "Auditoría", icono: "historial", miga: "Auditoría" },
    ],
  },
];

const SECCIONES = GRUPOS.flatMap((g) => g.secciones);

function seccionActual(pathname: string | null) {
  return SECCIONES.find((s) => pathname === s.ruta || pathname?.startsWith(s.ruta + "/"));
}

export function NavPanel() {
  const actual = seccionActual(usePathname());
  const raiz = useRef<HTMLSpanElement>(null);

  // En móvil el menú es una tira horizontal: se desplaza (sólo la tira, no la página) hasta la sección actual.
  useEffect(() => {
    const nav = raiz.current?.closest<HTMLElement>(".nav");
    const activo = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !activo || nav.scrollWidth <= nav.clientWidth) return;
    const desfase = activo.getBoundingClientRect().left - nav.getBoundingClientRect().left;
    nav.scrollLeft += desfase - 16;
  }, [actual]);

  return (
    <>
      <span ref={raiz} hidden />
      {GRUPOS.map((g, i) => (
        <div key={g.titulo ?? i} className="nav-grupo">
          {g.titulo && <div className="nav-titulo">{g.titulo}</div>}
          {g.secciones.map((s) => (
            <Link key={s.ruta} href={s.ruta} aria-current={s === actual ? "page" : undefined}>
              <Icono nombre={s.icono} /> {s.n}
            </Link>
          ))}
        </div>
      ))}
    </>
  );
}

export function MigasSeccion() {
  const actual = seccionActual(usePathname());
  if (!actual) return null;
  return (
    <>
      <Icono nombre="derecha" className="icono" />
      <strong>{actual.miga}</strong>
    </>
  );
}
