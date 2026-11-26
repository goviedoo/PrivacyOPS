"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { DEMO, DEMO_CIERRE_INCIDENTE } from "@/lib/demo";

const SIN_ERRORES: Record<string, string> = {};

// Transiciones manuales: iniciar evaluación (Abierto), cerrar (En mitigación, HU-27) y reabrir (Cerrado).
// En evaluación no hay acción aquí: se pasa a En mitigación al guardar la evaluación.
export function AccionesEstado({ incidenteId, estado }: { incidenteId: string; estado: string }) {
  const router = useRouter();
  const [motivo, setMotivo] = useState(DEMO && estado === "EN_MITIGACION" ? DEMO_CIERRE_INCIDENTE : "");
  const [verificado, setVerificado] = useState(false);
  const [errores, setErrores] = useState(SIN_ERRORES);
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const contenedor = useFocoErrores<HTMLDivElement>(errores);

  async function ejecutar(a: string) {
    setEnviando(true);
    setErrores(SIN_ERRORES);
    setGeneral("");
    try {
      const r = await enviarJson(`/api/v1/incidentes/${incidenteId}/estado`, "PATCH", { a, motivo, verificado });
      if (r.ok) {
        setMotivo("");
        setVerificado(false);
        router.refresh();
        return;
      }
      const data = erroresDe(r.data);
      setErrores(data.errors ?? {});
      setGeneral(data.errors ? "" : (data.error ?? "No se pudo cambiar el estado"));
    } finally {
      setEnviando(false);
    }
  }

  if (estado === "ABIERTO") {
    return (
      <div className="acciones">
        <button type="button" className="btn btn-primario" disabled={enviando} onClick={() => ejecutar("EN_EVALUACION")}>Iniciar evaluación</button>
        {general && <p className="error-campo" role="alert">{general}</p>}
      </div>
    );
  }
  if (estado !== "EN_MITIGACION" && estado !== "CERRADO") return <p className="muted">Registra la evaluación para pasar el incidente a En mitigación.</p>;

  const cerrar = estado === "EN_MITIGACION";
  return (
    <div ref={contenedor}>
      <CampoFormulario id="motivo" etiqueta={cerrar ? "Resumen de seguimiento" : "Justificación de la reapertura"} requerido error={errores.motivo}>
        <textarea id="motivo" rows={3} maxLength={5000} value={motivo} onChange={(e) => setMotivo(e.target.value)} {...atributosCampo("motivo", undefined, errores.motivo)} />
      </CampoFormulario>
      {cerrar && (
        <div className="campo">
          <label className="casilla">
            <input type="checkbox" checked={verificado} onChange={(e) => setVerificado(e.target.checked)} {...atributosCampo("verificado", undefined, errores.verificado)} />
            Verifiqué que las acciones de mitigación se ejecutaron
          </label>
          {errores.verificado && <span id="verificado-error" className="error-campo" role="alert">{errores.verificado}</span>}
        </div>
      )}
      <div className="acciones">
        <button type="button" className={cerrar ? "btn btn-primario" : "btn"} disabled={enviando || !motivo.trim() || (cerrar && !verificado)}
          onClick={() => ejecutar(cerrar ? "CERRADO" : "EN_EVALUACION")}>
          {cerrar ? "Cerrar incidente" : "Reabrir incidente"}
        </button>
      </div>
      {general && <p className="error-campo" role="alert">{general}</p>}
    </div>
  );
}
