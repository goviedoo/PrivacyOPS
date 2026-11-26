"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ESTADOS_ACCION, ETIQUETA_ESTADO_ACCION } from "@/modules/riesgos/reglas";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { DEMO, DEMO_MITIGACION } from "@/lib/demo";
import estilos from "./riesgos.module.css";

export type AccionCliente = {
  id: string;
  descripcion: string;
  responsable: string;
  fechaInicio: string;
  fechaTermino: string;
  estado: string;
  vencida: boolean;
};

// Fechas de calendario (DATE de MySQL llegan a medianoche UTC): se formatean en UTC para no perder un día.
const FECHA_DIA = new Intl.DateTimeFormat("es-CL", { timeZone: "UTC", day: "numeric", month: "short", year: "numeric" });
const fechaDia = (iso: string) => FECHA_DIA.format(new Date(iso));

const VACIA = { descripcion: "", responsable: "", fecha_inicio: "", fecha_termino: "" };

// HU-22: plan de mitigación del RAT. Las vencidas se destacan (fila y etiqueta); nunca se cierran solas.
export function PlanMitigacion({ ratId, acciones, conEvaluacion }: { ratId: string; acciones: AccionCliente[]; conEvaluacion: boolean }) {
  const router = useRouter();
  // Demo: propone la acción siguiente según cuántas ya hay (la 2.ª sale vencida).
  const sugerida = (n: number) => (DEMO ? DEMO_MITIGACION[n % DEMO_MITIGACION.length] : VACIA);
  const [nueva, setNueva] = useState(() => sugerida(acciones.length));
  const [responsables, setResponsables] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const contenedor = useFocoErrores<HTMLDivElement>(errores);

  async function enviar(url: string, metodo: "POST" | "PATCH", cuerpo: unknown, ok: string) {
    setEnviando(true);
    setErrores({});
    setAviso(null);
    try {
      const r = await enviarJson(url, metodo, cuerpo);
      if (!r.ok) {
        const data = erroresDe(r.data);
        // El alta marca los campos del formulario; un cambio en la tabla muestra su mensaje en el aviso.
        if (metodo === "POST") setErrores(data.errors ?? {});
        const texto = metodo === "PATCH" ? Object.values(data.errors ?? {})[0] : undefined;
        setAviso({ tipo: "error", texto: texto ?? data.error ?? "No se pudo guardar" });
        return false;
      }
      setAviso({ tipo: "ok", texto: ok });
      router.refresh();
      return true;
    } finally {
      setEnviando(false);
    }
  }

  async function crear() {
    if (await enviar("/api/v1/mitigacion", "POST", { ...nueva, tratamiento_id: ratId }, "Acción registrada")) setNueva(sugerida(acciones.length + 1));
  }

  const campo = (id: keyof typeof VACIA, etiqueta: string, tipo = "text") => (
    <CampoFormulario id={`mit-${id}`} etiqueta={etiqueta} requerido error={errores[id]}>
      <input
        id={`mit-${id}`}
        type={tipo}
        value={nueva[id]}
        disabled={enviando}
        onChange={(e) => setNueva((n) => ({ ...n, [id]: e.target.value }))}
        {...atributosCampo(`mit-${id}`, undefined, errores[id])}
      />
    </CampoFormulario>
  );

  return (
    <section className="tarjeta contenedor-tabla" ref={contenedor} aria-labelledby="titulo-mitigacion">
      <h2 id="titulo-mitigacion">Plan de mitigación</h2>
      {aviso && <p className={aviso.tipo === "ok" ? "aviso aviso-ok" : "aviso aviso-error"} role={aviso.tipo === "ok" ? "status" : "alert"}>{aviso.texto}</p>}

      {acciones.length === 0 ? (
        <p className="muted">Sin acciones de mitigación.</p>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla tabla-apilable">
            <thead>
              <tr><th>Acción</th><th>Responsable</th><th>Inicio</th><th>Término</th><th>Estado</th></tr>
            </thead>
            <tbody>
              {acciones.map((a) => {
                const responsable = responsables[a.id] ?? a.responsable;
                return (
                  <tr key={a.id} className={a.vencida ? estilos.vencida : undefined}>
                    <td><span className="celda-pila">{a.descripcion}{a.vencida && <span className="badge badge-peligro">Vencida</span>}</span></td>
                    <td data-label="Responsable">
                      <div className={estilos.fila}>
                        <input aria-label={`Responsable de ${a.id}`} value={responsable} disabled={enviando} onChange={(e) => setResponsables((r) => ({ ...r, [a.id]: e.target.value }))} />
                        <button
                          type="button"
                          className="btn"
                          disabled={enviando || responsable.trim() === a.responsable}
                          onClick={() => enviar(`/api/v1/mitigacion/${a.id}`, "PATCH", { responsable }, "Responsable actualizado")}
                        >
                          Guardar
                        </button>
                      </div>
                    </td>
                    <td data-label="Inicio">{fechaDia(a.fechaInicio)}</td>
                    <td data-label="Término">{fechaDia(a.fechaTermino)}</td>
                    <td data-label="Estado">
                      <select
                        aria-label={`Estado de ${a.id}`}
                        value={a.estado}
                        disabled={enviando}
                        onChange={(e) => enviar(`/api/v1/mitigacion/${a.id}`, "PATCH", { estado: e.target.value }, "Estado actualizado")}
                      >
                        {ESTADOS_ACCION.map((s) => <option key={s} value={s}>{ETIQUETA_ESTADO_ACCION[s]}</option>)}
                      </select>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <h3>Nueva acción</h3>
      {conEvaluacion ? (
        <>
          <div className="rejilla">
            <CampoFormulario id="mit-descripcion" etiqueta="Descripción" requerido error={errores.descripcion} className="campo campo-ancho">
              <textarea
                id="mit-descripcion"
                value={nueva.descripcion}
                disabled={enviando}
                onChange={(e) => setNueva((n) => ({ ...n, descripcion: e.target.value }))}
                {...atributosCampo("mit-descripcion", undefined, errores.descripcion)}
              />
            </CampoFormulario>
            {campo("responsable", "Responsable")}
            <span />
            {campo("fecha_inicio", "Fecha de inicio", "date")}
            {campo("fecha_termino", "Fecha de término", "date")}
          </div>
          <div className="acciones">
            <button type="button" className="btn btn-primario" disabled={enviando} onClick={crear}>Añadir acción</button>
          </div>
        </>
      ) : (
        <p className="muted">Registra primero la evaluación de riesgo: las acciones se asocian a la evaluación vigente.</p>
      )}
    </section>
  );
}
