"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";

// Mantiene al día el detalle de UNA solicitud: al volver a la pestaña vuelve a pedir solo los datos de esta ruta
// (router.refresh). Así se ve si otro administrador tomó o liberó la solicitud sin recargar a mano.
// Decisión (H7): sin sondeo periódico. Antes se refrescaba la RSC completa cada 15 s; ahora solo al volver a la pestaña.
// Una toma o liberación propia ya refresca en AccionActivo, y un 409 de la API también.
export function ActualizarDetalle() {
  const router = useRouter();

  useEffect(() => {
    const alVolver = () => {
      if (document.visibilityState === "visible") router.refresh();
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [router]);

  return null;
}
