"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState } from "react";
import { NIVELES, nivelDeMatriz, type Nivel } from "@/modules/riesgos/matriz";
import { ETIQUETA_TIPO_CONTROL, TIPOS_CONTROL, nivelResidual, type TipoControl } from "@/modules/riesgos/reglas";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { fechaHora } from "../../_components/fecha";
import { DEMO, DEMO_RIESGO } from "@/lib/demo";
import estilos from "./riesgos.module.css";

export type EvaluacionCliente = {
  id: string;
  fechaHora: string;
  usuario: string;
  probabilidad: string | null;
  impacto: string | null;
  inherente: string | null;
  residual: string;
  eipd: string | null;
  controles: { tipo: string; descripcion: string }[];
};

const CLASE_NIVEL: Record<string, string> = {
  Bajo: "badge badge-exito",
  Medio: "badge badge-advertencia",
  Alto: "badge badge-alerta",
  Crítico: "badge badge-peligro",
};
const NivelBadge = ({ nivel }: { nivel: string | null }) => <span className={CLASE_NIVEL[nivel ?? ""] ?? "badge"}>{nivel ?? "—"}</span>;
const IMPACTOS = [...NIVELES].reverse(); // Crítico arriba, como en el mockup

// HU-21: matriz probabilidad × impacto, controles, riesgo inherente y residual, EIPD e histórico de evaluaciones.
// El cálculo en vivo usa las mismas reglas puras que el servidor (matriz.ts, reglas.ts); el servidor recalcula al guardar.
export function EvaluacionRiesgo({ ratId, evaluaciones }: { ratId: string; evaluaciones: EvaluacionCliente[] }) {
  const router = useRouter();
  const vigente = evaluaciones[0];
  const [probabilidad, setProbabilidad] = useState<Nivel | null>((vigente?.probabilidad as Nivel) ?? (DEMO ? DEMO_RIESGO.probabilidad : null));
  const [impacto, setImpacto] = useState<Nivel | null>((vigente?.impacto as Nivel) ?? (DEMO ? DEMO_RIESGO.impacto : null));
  const [controles, setControles] = useState<{ tipo: TipoControl; descripcion: string }[]>(
    vigente?.controles.map((c) => ({ tipo: c.tipo as TipoControl, descripcion: c.descripcion })) ?? (DEMO ? DEMO_RIESGO.controles.map((c) => ({ ...c })) : [{ tipo: "TECNICO", descripcion: "" }]),
  );
  const [eipd, setEipd] = useState(vigente?.eipd ?? (DEMO ? DEMO_RIESGO.eipd : ""));
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const contenedor = useFocoErrores<HTMLDivElement>(errores);

  const inherente = probabilidad && impacto ? nivelDeMatriz(probabilidad, impacto) : null;
  const residual = inherente ? nivelResidual(inherente, controles.filter((c) => c.descripcion.trim()).map((c) => c.tipo)) : null;
  const cambiarControl = (i: number, c: Partial<{ tipo: TipoControl; descripcion: string }>) =>
    setControles((xs) => xs.map((x, j) => (j === i ? { ...x, ...c } : x)));

  async function guardar() {
    setEnviando(true);
    setErrores({});
    setAviso(null);
    try {
      const r = await enviarJson(`/api/v1/rat/${ratId}/evaluaciones`, "POST", { probabilidad, impacto, controles, eipd_referencia: eipd });
      if (!r.ok) {
        const data = erroresDe(r.data);
        setErrores(data.errors ?? {});
        setAviso({ tipo: "error", texto: data.error ?? "No se pudo guardar la evaluación" });
        return;
      }
      setAviso({ tipo: "ok", texto: "Evaluación registrada" });
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="tarjeta contenedor-tabla" ref={contenedor} aria-labelledby="titulo-evaluacion">
      <div className="cabecera-tarjeta">
        <h2 id="titulo-evaluacion">Evaluación de riesgo</h2>
        {vigente && (
          <span>
            Vigente: inherente <NivelBadge nivel={vigente.inherente} /> · residual <NivelBadge nivel={vigente.residual} />
          </span>
        )}
      </div>
      {!vigente && <p className="muted">Este tratamiento aún no tiene evaluación de riesgo.</p>}
      {aviso && <p className={aviso.tipo === "ok" ? "aviso aviso-ok" : "aviso aviso-error"} role={aviso.tipo === "ok" ? "status" : "alert"}>{aviso.texto}</p>}

      <p className="muted">Selecciona la celda de probabilidad e impacto.</p>
      <div className={estilos.matriz} role="group" aria-label="Matriz de riesgo: probabilidad por impacto">
        <span />
        {NIVELES.map((p) => <span key={p} className={estilos.eje}>Prob. {p}</span>)}
        {IMPACTOS.map((i) => (
          <Fragment key={i}>
            <span className={estilos.eje}>Impacto {i}</span>
            {NIVELES.map((p) => {
              const n = nivelDeMatriz(p, i);
              return (
                <button
                  key={p}
                  type="button"
                  className={`${estilos.celda} ${estilos[n]}`}
                  aria-pressed={probabilidad === p && impacto === i}
                  aria-label={`Probabilidad ${p}, impacto ${i}: nivel ${n}`}
                  disabled={enviando}
                  onClick={() => { setProbabilidad(p); setImpacto(i); }}
                >
                  {n}
                </button>
              );
            })}
          </Fragment>
        ))}
      </div>
      {(errores.probabilidad || errores.impacto) && <p className="error-campo" role="alert">Selecciona probabilidad e impacto en la matriz</p>}
      <p>
        {inherente ? <>Probabilidad {probabilidad} · Impacto {impacto} → inherente <NivelBadge nivel={inherente} /> · residual <NivelBadge nivel={residual} /></> : "Sin clasificar"}
      </p>
      <p className="ayuda">El residual baja un nivel cuando los controles cubren al menos dos tipos distintos (regla provisional).</p>

      <h3>Controles aplicados</h3>
      {controles.map((c, i) => (
        <div key={i} className={estilos.control}>
          <select aria-label={`Tipo del control ${i + 1}`} value={c.tipo} disabled={enviando} onChange={(e) => cambiarControl(i, { tipo: e.target.value as TipoControl })}>
            {TIPOS_CONTROL.map((t) => <option key={t} value={t}>{ETIQUETA_TIPO_CONTROL[t]}</option>)}
          </select>
          <input
            aria-label={`Descripción del control ${i + 1}`}
            value={c.descripcion}
            disabled={enviando}
            onChange={(e) => cambiarControl(i, { descripcion: e.target.value })}
            {...atributosCampo(`control-${i}`, undefined, errores.controles)}
          />
          <button type="button" className="btn" disabled={enviando || controles.length === 1} onClick={() => setControles((xs) => xs.filter((_, j) => j !== i))}>Quitar</button>
        </div>
      ))}
      {errores.controles && <p className="error-campo" role="alert">{errores.controles}</p>}
      <button type="button" className="btn" disabled={enviando} onClick={() => setControles((xs) => [...xs, { tipo: "TECNICO", descripcion: "" }])}>Añadir control</button>

      <CampoFormulario id="eval-eipd" etiqueta="Referencia de la EIPD o justificación" requerido={false} error={errores.eipd_referencia} className="campo campo-ancho">
        <textarea id="eval-eipd" value={eipd} disabled={enviando} onChange={(e) => setEipd(e.target.value)} {...atributosCampo("eval-eipd", undefined, errores.eipd_referencia)} />
      </CampoFormulario>
      <div className="acciones">
        <button type="button" className="btn btn-primario" disabled={enviando} onClick={guardar}>{vigente ? "Registrar nueva evaluación" : "Registrar evaluación"}</button>
      </div>

      {evaluaciones.length > 0 && (
        <>
          <h3>Histórico</h3>
          <div className="tabla-scroll">
            <table className="tabla tabla-apilable">
              <thead>
                <tr><th>Fecha</th><th>Usuario</th><th>Prob. / Impacto</th><th>Inherente</th><th>Residual</th><th>Controles</th><th>EIPD</th></tr>
              </thead>
              <tbody>
                {evaluaciones.map((e, i) => (
                  <tr key={e.id}>
                    <td><span className="celda-pila">{fechaHora(e.fechaHora)}{i === 0 && <span className="badge badge-info">Vigente</span>}</span></td>
                    <td data-label="Usuario">{e.usuario}</td>
                    <td data-label="Prob. / Impacto">{e.probabilidad} / {e.impacto}</td>
                    <td data-label="Inherente"><NivelBadge nivel={e.inherente} /></td>
                    <td data-label="Residual"><NivelBadge nivel={e.residual} /></td>
                    <td data-label="Controles" className="celda-texto">
                      <ul className="lista-controles">
                        {e.controles.map((c, j) => (
                          <li key={j}><span className="chip-id">{ETIQUETA_TIPO_CONTROL[c.tipo as TipoControl] ?? c.tipo}</span> {c.descripcion}</li>
                        ))}
                      </ul>
                    </td>
                    <td data-label="EIPD" className="celda-texto">{e.eipd ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}
