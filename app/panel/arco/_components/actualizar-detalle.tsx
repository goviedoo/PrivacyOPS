"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Mantiene al día el detalle de UNA solicitud: vuelve a pedir sólo los datos de esta ruta
// (router.refresh) cada 15 s y al volver a la pestaña. Así la página refleja si otro administrador
// tomó o liberó la solicitud sin recargar a mano. No actualiza mientras la pestaña está oculta.
const INTERVALO_MS = 15_000;

export function ActualizarDetalle() {
  const router = useRouter();

  useEffect(() => {
    const refrescar = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    const id = window.setInterval(refrescar, INTERVALO_MS);
    document.addEventListener("visibilitychange", refrescar);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", refrescar);
    };
  }, [router]);

  return null;
}
