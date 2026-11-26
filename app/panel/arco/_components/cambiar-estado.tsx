"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ESTADOS_CON_JUSTIFICATIVO } from "@/modules/arco/estados";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { DEMO, DEMO_JUSTIFICATIVO } from "@/lib/demo";

// estadoActual: el estado que se ve en pantalla; viaja como `desde` y el servidor rechaza si ya no coincide.
type Props = { solicitudId: string; estadoActual: string; siguientes: string[] };

// Acciones del mockup (pág. 8): cada transición disponible es un botón con su verbo.
const ACCION: Record<string, { texto: string; clase: string }> = {
  EN_PROCESO: { texto: "Pasar a revisión", clase: "btn btn-pill" },
  RESPONDIDA: { texto: "Aceptar y responder", clase: "btn btn-primario btn-pill" },
  RECHAZADA: { texto: "Rechazar solicitud", clase: "btn btn-peligro btn-pill" },
  CERRADA: { texto: "Cerrar solicitud", clase: "btn btn-primario btn-pill" },
};

const ID_JUSTIFICATIVO = "justificativo";

// Acciones sobre una solicitud que el administrador tiene tomada. Responder, rechazar y cerrar exigen texto.
export function CambiarEstado({ solicitudId, estadoActual, siguientes }: Props) {
  const router = useRouter();
  const [justificativo, setJustificativo] = useState(DEMO ? DEMO_JUSTIFICATIVO : "");
  const [enviando, setEnviando] = useState(false);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const vacio = justificativo.trim() === "";
  const contenedor = useFocoErrores<HTMLDivElement>(errores);

  async function ejecutar(destino: string) {
    setEnviando(true);
    setErrores({});
    setGeneral("");
    try {
      const r = await enviarJson(`/api/v1/arco/${solicitudId}/estado`, "PATCH", { a: destino, justificativo, desde: estadoActual });
      if (r.ok) {
        setJustificativo("");
        router.refresh();
        return;
      }
      // 409: la solicitud cambió o ya no es tuya. Se recarga para mostrar su situación real (el texto escrito se conserva).
      if (r.status === 409) router.refresh();
      const data = erroresDe(r.data);
      const campos = data.errors ?? {};
      setErrores(campos);
      // Un error de campo va junto a su control; el general solo si no hay error de campo.
      setGeneral(campos[ID_JUSTIFICATIVO] ? "" : (data.error ?? "No se pudo cambiar el estado"));
    } finally {
      setEnviando(false);
    }
  }

  const requiere = (destino: string) => ESTADOS_CON_JUSTIFICATIVO.includes(destino as (typeof ESTADOS_CON_JUSTIFICATIVO)[number]);
  const hayAccionQueRequiereTexto = siguientes.some(requiere);

  return (
    <div ref={contenedor} className="acciones-arco">
      {hayAccionQueRequiereTexto && (
        <CampoFormulario id={ID_JUSTIFICATIVO} etiqueta="Justificativo o respuesta al titular" requerido error={errores[ID_JUSTIFICATIVO]}>
          <textarea
            id={ID_JUSTIFICATIVO}
            rows={4}
            value={justificativo}
            onChange={(e) => setJustificativo(e.target.value)}
            {...atributosCampo(ID_JUSTIFICATIVO, undefined, errores[ID_JUSTIFICATIVO])}
          />
        </CampoFormulario>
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
      {general && <p className="error-campo" role="alert">{general}</p>}
    </div>
  );
}
