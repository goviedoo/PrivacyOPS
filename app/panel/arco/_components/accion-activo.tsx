"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

type Props = {
  solicitudId: string;
  activo: boolean;
  tomadaPorMi: boolean;
  puedeGestionar: boolean;
  terminada: boolean;
  etiquetaEstado: string;
};

// Único componente cliente de la vista: toma y libera la solicitud (activo) y refresca los datos del servidor.
export function AccionActivo({ solicitudId, activo, tomadaPorMi, puedeGestionar, terminada, etiquetaEstado }: Props) {
  const router = useRouter();
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");

  async function ejecutar(metodo: "POST" | "DELETE") {
    setEnviando(true);
    setError("");
    const r = await fetch(`/api/v1/arco/${solicitudId}/activo`, { method: metodo });
    setEnviando(false);
    if (!r.ok) {
      const data = await r.json().catch(() => ({}));
      setError(data.error ?? "No se pudo completar la acción");
      // Refresca para reflejar quién tiene la solicitud ahora; el error se conserva en estado y se muestra en todas las ramas.
      router.refresh();
      return;
    }
    router.refresh();
  }

  // El error se muestra en cualquier rama: tras el refresco la rama puede cambiar (p. ej. 409 -> "Otro administrador").
  const avisoError = error ? <p className="error-campo" role="alert">{error}</p> : null;

  if (activo && tomadaPorMi) {
    return (
      <div className="accion-solicitud">
        <p className="muted">Estás gestionando esta solicitud. Libérala cuando termines.</p>
        <button className="btn btn-primario btn-pill" disabled={enviando} onClick={() => ejecutar("DELETE")}>
          Liberar solicitud
        </button>
        {avisoError}
      </div>
    );
  }

  if (activo) {
    return (
      <div className="accion-solicitud">
        <p className="muted" role="status">Otro administrador está gestionando esta solicitud. Podrás tomarla si no tiene actividad durante 30 minutos.</p>
        {avisoError}
      </div>
    );
  }

  if (terminada) {
    return (
      <div className="accion-solicitud">
        <p className="muted" role="status">Solicitud {etiquetaEstado.toLowerCase()}: ya no se puede tomar.</p>
        {avisoError}
      </div>
    );
  }

  if (!puedeGestionar) {
    return (
      <div className="accion-solicitud">
        <p className="muted" role="status">Tu rol puede consultar esta solicitud, pero no tomarla.</p>
        {avisoError}
      </div>
    );
  }

  return (
    <div className="accion-solicitud">
      <p className="muted">Toma la solicitud para trabajarla. Nadie más podrá gestionarla mientras la tengas.</p>
      <button className="btn btn-primario btn-pill" disabled={enviando} onClick={() => ejecutar("POST")}>
        Tomar solicitud
      </button>
      {avisoError}
    </div>
  );
}
