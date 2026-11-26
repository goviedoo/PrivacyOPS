"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { elevaPorRat, esAltoRiesgo, nivelPropuesto, type RatParaPropuesta } from "@/modules/incidentes/reglas";
import { NIVELES, esNivel, nivelDeMatriz, type Nivel } from "@/modules/riesgos/matriz";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { DEMO, DEMO_EVALUACION_INCIDENTE } from "@/lib/demo";
import estilos from "./incidentes.module.css";

type Valores = {
  tipologia_datos: string;
  titulares_afectados: string;
  sistemas_afectados_n: string;
  probabilidad: string;
  impacto: string;
  nivel_asignado: string;
  justificacion_ajuste: string;
  notificar_apdp: string; // "si" | "no" | ""
  fundamento_notificacion: string;
};
export type EvaluacionPrevia = Omit<Valores, "titulares_afectados" | "sistemas_afectados_n" | "notificar_apdp" | "justificacion_ajuste"> & {
  titulares_afectados: number;
  sistemas_afectados_n: number;
  notificar_apdp: boolean;
  justificacion_ajuste: string | null;
};

const SIN_ERRORES: Record<string, string> = {};
const VACIO: Valores = {
  tipologia_datos: "", titulares_afectados: "", sistemas_afectados_n: "", probabilidad: "", impacto: "",
  nivel_asignado: "", justificacion_ajuste: "", notificar_apdp: "", fundamento_notificacion: "",
};

// HU-25: evaluación de impacto. La propuesta se calcula en vivo con la misma regla que el servidor (reglas.ts);
// el servidor la recalcula al guardar. Una nueva evaluación parte de la vigente.
export function FormularioEvaluacion({ incidenteId, rats, previa }: { incidenteId: string; rats: RatParaPropuesta[]; previa: EvaluacionPrevia | null }) {
  const router = useRouter();
  const [v, setV] = useState<Valores>(
    previa
      ? {
          ...previa,
          titulares_afectados: String(previa.titulares_afectados),
          sistemas_afectados_n: String(previa.sistemas_afectados_n),
          notificar_apdp: previa.notificar_apdp ? "si" : "no",
          justificacion_ajuste: previa.justificacion_ajuste ?? "",
        }
      : DEMO ? DEMO_EVALUACION_INCIDENTE : VACIO,
  );
  const [errores, setErrores] = useState(SIN_ERRORES);
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoErrores<HTMLFormElement>(errores);

  const propuesto = esNivel(v.probabilidad) && esNivel(v.impacto) ? nivelPropuesto(v.probabilidad, v.impacto, rats) : null;
  // Sin elección explícita, el nivel asignado es el propuesto.
  const asignado = v.nivel_asignado || propuesto || "";
  const ajustado = Boolean(propuesto && asignado && asignado !== propuesto);
  const cambiar = (campo: keyof Valores) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
    setV((x) => ({ ...x, [campo]: e.target.value }));
  const numero = (s: string) => (s.trim() === "" ? null : Number(s));

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setGeneral("");
    try {
      const r = await enviarJson(`/api/v1/incidentes/${incidenteId}/evaluacion`, "POST", {
        ...v,
        nivel_asignado: asignado,
        titulares_afectados: numero(v.titulares_afectados),
        sistemas_afectados_n: numero(v.sistemas_afectados_n),
        notificar_apdp: v.notificar_apdp === "" ? null : v.notificar_apdp === "si",
        justificacion_ajuste: ajustado ? v.justificacion_ajuste : "",
      });
      if (r.ok) {
        setErrores(SIN_ERRORES);
        router.refresh();
        return;
      }
      const data = erroresDe(r.data);
      setErrores(data.errors ?? {});
      setGeneral(data.errors ? "Revisa los campos marcados." : (data.error ?? "No se pudo guardar la evaluación."));
    } finally {
      setEnviando(false);
    }
  }

  const selectorNivel = (id: "probabilidad" | "impacto" | "nivel_asignado", etiqueta: string, valor: string) => (
    <CampoFormulario id={id} etiqueta={etiqueta} requerido error={errores[id]}>
      <select id={id} value={valor} onChange={cambiar(id)} {...atributosCampo(id, undefined, errores[id])}>
        <option value="">Selecciona…</option>
        {NIVELES.map((n) => <option key={n} value={n}>{n}</option>)}
      </select>
    </CampoFormulario>
  );

  return (
    <form ref={formulario} onSubmit={enviar} noValidate>
      {general && <p className="aviso aviso-error" role="alert">{general}</p>}
      <div className="rejilla">
        <CampoFormulario id="tipologia_datos" etiqueta="Tipología de datos afectados" requerido error={errores.tipologia_datos} className="campo campo-ancho">
          <input id="tipologia_datos" maxLength={255} value={v.tipologia_datos} onChange={cambiar("tipologia_datos")} {...atributosCampo("tipologia_datos", undefined, errores.tipologia_datos)} />
        </CampoFormulario>
        <CampoFormulario id="titulares_afectados" etiqueta="Titulares afectados (estimación)" requerido error={errores.titulares_afectados}>
          <input id="titulares_afectados" type="number" min={0} step={1} inputMode="numeric" value={v.titulares_afectados} onChange={cambiar("titulares_afectados")}
            {...atributosCampo("titulares_afectados", undefined, errores.titulares_afectados)} />
        </CampoFormulario>
        <CampoFormulario id="sistemas_afectados_n" etiqueta="Sistemas afectados (cantidad)" requerido error={errores.sistemas_afectados_n}>
          <input id="sistemas_afectados_n" type="number" min={0} step={1} inputMode="numeric" value={v.sistemas_afectados_n} onChange={cambiar("sistemas_afectados_n")}
            {...atributosCampo("sistemas_afectados_n", undefined, errores.sistemas_afectados_n)} />
        </CampoFormulario>
        {selectorNivel("probabilidad", "Probabilidad", v.probabilidad)}
        {selectorNivel("impacto", "Impacto", v.impacto)}
        <div className="campo campo-ancho" aria-live="polite">
          {propuesto ? (
            <p>
              Nivel propuesto: <strong>{propuesto}</strong>
              {elevaPorRat(rats) && <span className="muted"> (matriz: {nivelDeMatriz(v.probabilidad as Nivel, v.impacto as Nivel)}; +1 por RAT vigente con datos sensibles o a gran escala)</span>}
            </p>
          ) : (
            <p className="muted">Selecciona probabilidad e impacto para ver el nivel propuesto.</p>
          )}
        </div>
        {selectorNivel("nivel_asignado", "Nivel asignado", asignado)}
        {ajustado && (
          <CampoFormulario id="justificacion_ajuste" etiqueta="Justificación del ajuste" requerido error={errores.justificacion_ajuste} className="campo campo-ancho">
            <textarea id="justificacion_ajuste" rows={2} maxLength={5000} value={v.justificacion_ajuste} onChange={cambiar("justificacion_ajuste")}
              {...atributosCampo("justificacion_ajuste", undefined, errores.justificacion_ajuste)} />
          </CampoFormulario>
        )}
        <fieldset className={`campo campo-ancho ${estilos.grupo} ${esAltoRiesgo(asignado) ? estilos.destacado : ""}`} aria-describedby={errores.notificar_apdp ? "notificar_apdp-error" : undefined}>
          <legend>¿Corresponde notificar a la APDP? <span className="marca-requerido">obligatorio</span></legend>
          {esAltoRiesgo(asignado) && <p className="aviso aviso-alerta">Riesgo {asignado}: revisa con especial cuidado la decisión de notificación.</p>}
          <label className="casilla"><input type="radio" name="notificar_apdp" value="si" checked={v.notificar_apdp === "si"} onChange={cambiar("notificar_apdp")} /> Sí, corresponde notificar</label>
          <label className="casilla"><input type="radio" name="notificar_apdp" value="no" checked={v.notificar_apdp === "no"} onChange={cambiar("notificar_apdp")} /> No corresponde notificar</label>
          {errores.notificar_apdp && <span id="notificar_apdp-error" className="error-campo" role="alert">{errores.notificar_apdp}</span>}
        </fieldset>
        <CampoFormulario id="fundamento_notificacion" etiqueta="Fundamento de la decisión" requerido error={errores.fundamento_notificacion} className="campo campo-ancho">
          <textarea id="fundamento_notificacion" rows={3} maxLength={5000} value={v.fundamento_notificacion} onChange={cambiar("fundamento_notificacion")}
            {...atributosCampo("fundamento_notificacion", undefined, errores.fundamento_notificacion)} />
        </CampoFormulario>
      </div>
      <div className="acciones">
        <button className="btn btn-primario" type="submit" disabled={enviando}>{enviando ? "Guardando…" : "Guardar evaluación"}</button>
      </div>
    </form>
  );
}
