"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ESTADOS_CON_JUSTIFICATIVO } from "@/modules/arco/estados";

type Props = { solicitudId: string; siguientes: string[] };

// Acciones del mockup (pág. 8): cada transición disponible es un botón con su verbo.
const ACCION: Record<string, { texto: string; clase: string }> = {
  EN_PROCESO: { texto: "Pasar a revisión", clase: "btn btn-pill" },
  RESPONDIDA: { texto: "Aceptar y responder", clase: "btn btn-primario btn-pill" },
  RECHAZADA: { texto: "Rechazar solicitud", clase: "btn btn-peligro btn-pill" },
  CERRADA: { texto: "Cerrar solicitud", clase: "btn btn-primario btn-pill" },
};

// Acciones sobre una solicitud que el administrador tiene tomada. Responder, rechazar y cerrar exigen texto.
export function CambiarEstado({ solicitudId, siguientes }: Props) {
  const router = useRouter();
  const [justificativo, setJustificativo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const vacio = justificativo.trim() === "";

  async function ejecutar(destino: string) {
    setEnviando(true);
    setErrores({});
    const r = await fetch(`/api/v1/arco/${solicitudId}/estado`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ a: destino, justificativo }),
    });
    setEnviando(false);
    if (r.ok) {
      setJustificativo("");
      return router.refresh();
    }
    const data = await r.json().catch(() => ({}));
    setErrores(data.errors ?? { general: data.error ?? "No se pudo cambiar el estado" });
  }

  const requiere = (destino: string) => ESTADOS_CON_JUSTIFICATIVO.includes(destino as (typeof ESTADOS_CON_JUSTIFICATIVO)[number]);
  const hayAccionQueRequiereTexto = siguientes.some(requiere);

  return (
    <div className="acciones-arco">
      {hayAccionQueRequiereTexto && (
        <div className="campo">
          <label htmlFor="justificativo">
            Justificativo o respuesta al titular <span className="obligatorio">*</span>
          </label>
          <textarea
            id="justificativo"
            rows={4}
            value={justificativo}
            onChange={(e) => setJustificativo(e.target.value)}
            aria-invalid={Boolean(errores.justificativo)}
          />
          {errores.justificativo && <span className="error-campo" role="alert">{errores.justificativo}</span>}
        </div>
      )}
      <div className="botones-arco">
        {siguientes.map((destino) => {
          const accion = ACCION[destino] ?? { texto: destino, clase: "btn btn-pill" };
          const bloqueada = enviando || (requiere(destino) && vacio);
          return (
            <button key={destino} type="button" className={accion.clase} disabled={bloqueada} onClick={() => ejecutar(destino)}>
              {accion.texto}
            </button>
          );
        })}
      </div>
      {hayAccionQueRequiereTexto && vacio && <p className="muted">Escribe el justificativo para habilitar las acciones que lo requieren.</p>}
      {errores.general && <p className="error-campo" role="alert">{errores.general}</p>}
    </div>
  );
}
