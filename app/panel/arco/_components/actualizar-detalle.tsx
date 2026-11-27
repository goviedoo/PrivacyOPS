"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";

// Cada cuánto se revisa si otro administrador cambió el responsable o el estado de la solicitud (solo con la pestaña visible).
const INTERVALO_MS = 8000;

type Props = { solicitudId: string; estado: string; responsableId: string | null };

// Mantiene al día el detalle de UNA solicitud para que dos administradores no trabajen con vistas viejas.
// Consulta un endpoint liviano (GET .../activo: estado y responsable, sin auditoría) y solo si algo cambió vuelve a pedir
// la página (router.refresh). Así una reasignación o un cambio de estado se ven a los pocos segundos, sin el costo de
// refrescar la página completa en cada vuelta. Con la pestaña oculta no consulta; al volver a ella revisa de inmediato.
// El servidor sigue siendo la garantía: el cambio de estado es un UPDATE condicionado (409 si hay conflicto).
export function ActualizarDetalle({ solicitudId, estado, responsableId }: Props) {
  const router = useRouter();
  const firma = `${estado}|${responsableId}`;
  const firmaActual = useRef(firma);
  firmaActual.current = firma;

  useEffect(() => {
    let cancelado = false;
    let enCurso = false;

    async function revisar() {
      if (enCurso || document.visibilityState !== "visible") return;
      enCurso = true;
      try {
        const r = await fetch(`/api/v1/arco/${solicitudId}/activo`, { cache: "no-store" });
        if (cancelado) return;
        if (r.status === 404) return router.refresh(); // ya no existe o dejó de estar asignada a quien la mira
        if (!r.ok) return;
        const d = (await r.json()) as { estado_arco_id: string; responsable_id: string | null };
        if (`${d.estado_arco_id}|${d.responsable_id}` !== firmaActual.current) router.refresh();
      } catch {
        // Sin red: se reintenta en la siguiente vuelta.
      } finally {
        enCurso = false;
      }
    }

    const intervalo = window.setInterval(revisar, INTERVALO_MS);
    const alVolver = () => void revisar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      cancelado = true;
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [router, solicitudId]);

  return null;
}
