"use client";

import { Fragment, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { Modulo } from "@/modules/usuarios/permisos";
import { Icono, type NombreIcono } from "../../_components/iconos";

// Secciones del panel: grupo, ruta base, icono y texto de las migas.
// modulo: clave de la matriz de permisos (HU-05). El layout (servidor) pasa los módulos visibles para el rol.
type Grupo = "inicio" | "cumplimiento" | "administracion";
type Seccion = { ruta: string; modulo: Modulo; n: string; icono: NombreIcono; miga: string; grupo: Grupo; exacta?: boolean };

const SECCIONES: Seccion[] = [
  { ruta: "/panel", modulo: "dashboard", n: "Inicio", icono: "inicio", miga: "Inicio", grupo: "inicio", exacta: true },
  { ruta: "/panel/rat", modulo: "rat", n: "Registro de tratamientos", icono: "documento", miga: "Registro de tratamientos (RAT)", grupo: "cumplimiento" },
  { ruta: "/panel/arco", modulo: "arco", n: "Solicitudes ARCO+", icono: "bandeja", miga: "Solicitudes ARCO+", grupo: "cumplimiento" },
  { ruta: "/panel/incidentes", modulo: "incidentes", n: "Incidentes", icono: "alerta", miga: "Incidentes", grupo: "cumplimiento" },
  { ruta: "/panel/reportes", modulo: "reportes", n: "Reportes de mitigación", icono: "herramienta", miga: "Reportes de mitigación", grupo: "cumplimiento" },
  { ruta: "/panel/riesgos", modulo: "riesgos", n: "Riesgos y KPIs", icono: "grafico", miga: "Riesgos y KPIs", grupo: "cumplimiento" },
  { ruta: "/panel/usuarios", modulo: "cuentas", n: "Usuarios y roles", icono: "usuarios", miga: "Usuarios y roles", grupo: "administracion" },
  { ruta: "/panel/auditoria", modulo: "auditoria", n: "Auditoría", icono: "historial", miga: "Auditoría", grupo: "administracion" },
];

const GRUPOS: { id: Grupo; titulo?: string }[] = [
  { id: "inicio" },
  { id: "cumplimiento", titulo: "Cumplimiento" },
  { id: "administracion", titulo: "Administración" },
];

function coincide(s: Seccion, pathname: string | null) {
  if (!pathname) return false;
  return s.exacta ? pathname === s.ruta : pathname === s.ruta || pathname.startsWith(s.ruta + "/");
}

function seccionActual(pathname: string | null) {
  return SECCIONES.find((s) => coincide(s, pathname));
}

// HU-05 criterio 2: solo se muestran las secciones con permiso de consulta para el rol.
export function NavPanel({ modulos }: { modulos: readonly string[] }) {
  const actual = seccionActual(usePathname());
  const marca = useRef<HTMLSpanElement>(null);

  // En pantallas angostas el menú es una fila desplazable: se desplaza (solo la fila, no la página) hasta la sección actual.
  useEffect(() => {
    const nav = marca.current?.closest<HTMLElement>(".nav");
    const activo = nav?.querySelector<HTMLElement>('[aria-current="page"]');
    if (!nav || !activo || nav.scrollWidth <= nav.clientWidth) return;
    nav.scrollLeft += activo.getBoundingClientRect().left - nav.getBoundingClientRect().left - 16;
  }, [actual]);

  return (
    <>
      <span ref={marca} hidden />
      {GRUPOS.map((g) => {
        const items = SECCIONES.filter((s) => s.grupo === g.id && modulos.includes(s.modulo));
        if (items.length === 0) return null;
        return (
          <Fragment key={g.id}>
            {g.titulo && <div className="nav-titulo">{g.titulo}</div>}
            {items.map((s) => {
              const activa = s === actual;
              return (
                <Link key={s.ruta} href={s.ruta} aria-current={activa ? "page" : undefined}>
                  <Icono nombre={s.icono} /> {s.n}
                </Link>
              );
            })}
          </Fragment>
        );
      })}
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
