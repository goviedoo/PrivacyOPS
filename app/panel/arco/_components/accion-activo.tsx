"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { enviarJson, erroresDe } from "../../_components/api-cliente";

type Props = {
  solicitudId: string;
  activo: boolean;
  tomadaPorMi: boolean;
  puedeGestionar: boolean;
  terminada: boolean;
  etiquetaEstado: string;
  // Nombre del responsable cuando el usuario es OPERATIVO y no es él: la API le daría 409 al tomarla.
  asignadaA: string | null;
};

// Único componente cliente de la vista: toma y libera la solicitud (activo) y refresca los datos del servidor.
export function AccionActivo({ solicitudId, activo, tomadaPorMi, puedeGestionar, terminada, etiquetaEstado, asignadaA }: Props) {
  const router = useRouter();
  const contenedor = useRef<HTMLDivElement>(null);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState("");
  const [acciones, setAcciones] = useState(0);

  // H4: al tomar o liberar, el botón cambia de rama y se desmonta (el foco iría a body). El contenedor persiste entre
  // ramas, así que el foco vuelve a él tras cada acción.
  useEffect(() => {
    if (acciones > 0) contenedor.current?.focus();
  }, [acciones]);

  async function ejecutar(metodo: "POST" | "DELETE") {
    setEnviando(true);
    setError("");
    try {
      const r = await enviarJson(`/api/v1/arco/${solicitudId}/activo`, metodo);
      if (!r.ok) setError(erroresDe(r.data).error ?? "No se pudo completar la acción");
    } finally {
      setEnviando(false);
      setAcciones((n) => n + 1);
      // Refresca siempre: tras un 409 la rama puede cambiar (p. ej. "Otro administrador" o "Solicitud cerrada").
      router.refresh();
    }
  }

  // Quien tiene la toma la libera; si no, el aviso de asignada gana a "Otro administrador". Terminadas: sin cambio.
  let contenido;
  if (activo && tomadaPorMi) {
    contenido = (
      <>
        <p className="muted">Estás gestionando esta solicitud. Libérala cuando termines.</p>
        <button type="button" className="btn btn-primario btn-pill" disabled={enviando} onClick={() => ejecutar("DELETE")}>
          Liberar solicitud
        </button>
      </>
    );
  } else if (asignadaA && !terminada) {
    contenido = <p className="muted" role="status">Asignada a {asignadaA}. Solo su responsable puede tomarla.</p>;
  } else if (activo) {
    contenido = (
      <p className="muted" role="status">Otro administrador está gestionando esta solicitud. Podrás tomarla si no tiene actividad durante 30 minutos.</p>
    );
  } else if (terminada) {
    contenido = <p className="muted" role="status">Solicitud {etiquetaEstado.toLowerCase()}: ya no se puede tomar.</p>;
  } else if (!puedeGestionar) {
    contenido = <p className="muted" role="status">Tu rol puede consultar esta solicitud, pero no tomarla.</p>;
  } else {
    contenido = (
      <>
        <p className="muted">Toma la solicitud para trabajarla. Nadie más podrá gestionarla mientras la tengas.</p>
        <button type="button" className="btn btn-primario btn-pill" disabled={enviando} onClick={() => ejecutar("POST")}>
          Tomar solicitud
        </button>
      </>
    );
  }

  // El error se muestra en cualquier rama: tras el refresco la rama puede cambiar.
  return (
    <div ref={contenedor} tabIndex={-1} className="accion-solicitud">
      {contenido}
      {error && <p className="error-campo" role="alert">{error}</p>}
    </div>
  );
}
