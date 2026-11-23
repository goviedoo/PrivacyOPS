"use client";

import { usePathname } from "next/navigation";
import { Icono } from "../../_components/iconos";

// Secciones del bloque "Cumplimiento": ruta base, icono y texto de las migas.
const SECCIONES = [
  { ruta: "/panel/rat", n: "Registro de tratamientos", icono: "documento", miga: "Registro de tratamientos (RAT)" },
  { ruta: "/panel/arco", n: "Solicitudes ARCO+", icono: "bandeja", miga: "Solicitudes ARCO+" },
] as const;

function seccionActual(pathname: string | null) {
  return SECCIONES.find((s) => pathname === s.ruta || pathname?.startsWith(s.ruta + "/"));
}

export function NavCumplimiento() {
  const actual = seccionActual(usePathname());
  return (
    <>
      {SECCIONES.map((s) => {
        const activa = s === actual;
        return (
          <a key={s.ruta} href={s.ruta} aria-current={activa ? "page" : undefined}>
            <Icono nombre={s.icono} /> {s.n}
          </a>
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
