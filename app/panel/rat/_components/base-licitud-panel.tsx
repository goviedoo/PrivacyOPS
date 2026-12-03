"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import { BASE_INFO, CAMPOS_SUBTABLA, SUBTABLA_DE_BASE, type Base, type Subtabla } from "@/modules/rat/licitud-reglas";
import { ESTADO } from "@/modules/rat/dominios";
import { LONGITUD_SUBTABLA } from "@/modules/rat/longitudes";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { fechaCorta } from "../../_components/fecha";
import { isoDia } from "@/lib/fecha";

// Etiquetas de la prueba que pide cada base (02-modelo-bd.md §2).
const ETIQUETAS: Record<string, string> = {
  forma_obtencion: "¿Cómo se obtuvo el consentimiento?",
  registro_evidencia_ref: "Evidencia del consentimiento",
  fecha_obtencion: "Fecha de obtención",
  canal_revocacion: "Cómo puede revocarlo el titular",
  interes_invocado: "Interés que se invoca",
  ponderacion_ref: "Dónde está la ponderación (documento)",
  resultado_ponderacion: "Resultado de la ponderación",
  mecanismo_oposicion: "Cómo puede oponerse el titular",
  fecha_ponderacion: "Fecha de la ponderación",
  contrato_ref: "Contrato o acuerdo que respalda el tratamiento",
  es_precontractual: "Es una medida precontractual (a solicitud del titular)",
  norma_ref: "Norma y artículo (ej. Código Tributario art. 17)",
  causal_art16: "Causal del artículo 16",
  consentiente: "Quién consiente (padres o representante)",
  verificacion_edad_metodo: "Cómo se verificó la edad",
  evidencia_ref: "Dónde está la evidencia (documento, versión, ubicación)",
};
// Consentimiento: hoy solo se obtiene y se revoca en la página de consentimientos del sistema (editables).
const PREDETERMINADOS: Record<string, string> = {
  forma_obtencion: "Aceptación del término en la página de consentimientos del sistema de la empresa (acto afirmativo)",
  canal_revocacion: "Página de consentimientos del sistema de la empresa (mismo medio del otorgamiento, art. 12)",
};
// Debe coincidir con TERMINO_VIGENTE de modules/consentimiento/service (no se importa: ese módulo usa node:crypto).
const TERMINO_VIGENTE = "TERMINO_VIGENTE";
const CONTEO: [string, string, string][] = [
  ["OTORGADO", "otorgado", "otorgados"], ["PENDIENTE", "pendiente", "pendientes"],
  ["RECHAZADO", "rechazado", "rechazados"], ["REVOCADO", "revocado", "revocados"],
];

export type EvidenciasTermino = {
  actual: { id: string; termino: string; registrado: boolean };
  evidencias: { id: string; fecha: string; termino: string; alterada: boolean; conteo: Partial<Record<string, number>> }[];
};

const FECHAS = new Set(["fecha_obtencion", "fecha_ponderacion"]);
const AREA = new Set([
  "forma_obtencion", "interes_invocado", "resultado_ponderacion", "mecanismo_oposicion", "verificacion_edad_metodo",
  "causal_art16", "norma_ref", "contrato_ref", "ponderacion_ref", "canal_revocacion", "registro_evidencia_ref", "evidencia_ref",
]);

export type PanelLicitud = {
  ratId: string;
  estadoRegistro: string;
  estadoBaseLicitud: "sugerido" | "revisado";
  baseLicitudConfirmada: Base | null;
  baseRevisadaPor: string | null;
  baseRevisadaAt: string | null;
  candidatos: Base[];
  cambio: boolean;
  licitud: Record<string, unknown> | null;
  evidencias: EvidenciasTermino | null;
};

// Valor inicial de un campo de la subtabla (fechas como YYYY-MM-DD, booleanos como Sí/No).
function inicial(licitud: Record<string, unknown> | null, campo: string): string {
  const v = licitud?.[campo];
  if (v == null) return "";
  if (v instanceof Date) return isoDia(v);
  if (typeof v === "boolean") return v ? "si" : "no";
  return String(v);
}

export function BaseLicitudPanel({ rat }: { rat: PanelLicitud }) {
  const router = useRouter();
  const bloqueado = rat.estadoRegistro === ESTADO.DADO_DE_BAJA;
  const [base, setBase] = useState<Base | "">(rat.estadoBaseLicitud === "revisado" && rat.baseLicitudConfirmada ? rat.baseLicitudConfirmada : (rat.candidatos[0] ?? ""));
  const [valores, setValores] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [confirmandoReabrir, setConfirmandoReabrir] = useState(false);
  const contenedor = useFocoErrores<HTMLDivElement>(errores);

  const sub: Subtabla | null = base ? SUBTABLA_DE_BASE[base] : null;
  const campos = sub ? [...CAMPOS_SUBTABLA[sub].requeridos, ...CAMPOS_SUBTABLA[sub].opcionales] : [];
  const requeridos = new Set(sub ? CAMPOS_SUBTABLA[sub].requeridos : []);
  const esConsentimiento = sub === "licitud_consentimiento";
  const ev = esConsentimiento ? rat.evidencias : null;
  const valor = (c: string) => {
    if (valores[c] !== undefined) return valores[c];
    const guardado = inicial(rat.estadoBaseLicitud === "revisado" && base === rat.baseLicitudConfirmada ? rat.licitud : null, c);
    if (guardado || !ev) return guardado;
    // Sin valor guardado: la evidencia del término actual (o registrarla al confirmar) y los textos de este sistema.
    if (c === "registro_evidencia_ref") return ev.actual.registrado ? ev.actual.id : TERMINO_VIGENTE;
    return PREDETERMINADOS[c] ?? "";
  };
  const pendiente = base ? BASE_INFO[base].pendiente : false;
  const maxLongitud = (c: string): number | undefined => {
    const limite = sub ? LONGITUD_SUBTABLA[sub][c] : undefined;
    return typeof limite === "number" ? limite : undefined;
  };

  async function confirmar() {
    if (!base) return;
    setEnviando(true);
    setErrores({});
    setAviso(null);
    try {
      const licitud = Object.fromEntries(campos.map((c) => [c, c === "es_precontractual" ? valor(c) === "si" : valor(c)]));
      const r = await enviarJson(`/api/v1/rat/${rat.ratId}/base-licitud`, "POST", { base, licitud });
      if (!r.ok) {
        const data = erroresDe(r.data);
        setErrores(data.errors ?? {});
        setAviso({ tipo: "error", texto: data.error ?? "No se pudo confirmar la base" });
        return;
      }
      setAviso({ tipo: "ok", texto: "Base confirmada" });
      setValores({});
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  // H13: reabrir borra la subtabla de licitud; pide confirmación explícita (mismo patrón que estado-cuenta).
  async function reabrir() {
    setEnviando(true);
    setAviso(null);
    try {
      const r = await enviarJson(`/api/v1/rat/${rat.ratId}/base-licitud`, "DELETE");
      if (!r.ok) {
        setAviso({ tipo: "error", texto: erroresDe(r.data).error ?? "No se pudo reabrir" });
        return;
      }
      setConfirmandoReabrir(false);
      setValores({});
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  if (rat.candidatos.length === 0) {
    return <p className="muted">Elige finalidad, titular y categoría de dato para ver la base sugerida.</p>;
  }

  return (
    <div ref={contenedor} className="base-panel">
      {rat.estadoBaseLicitud === "revisado" && rat.baseLicitudConfirmada && (
        <div className="aviso aviso-ok" role="status">
          <strong>Base confirmada:</strong> {BASE_INFO[rat.baseLicitudConfirmada].etiqueta} ({BASE_INFO[rat.baseLicitudConfirmada].articulo})
          {rat.baseRevisadaPor && <> · por {rat.baseRevisadaPor}</>}
          {rat.baseRevisadaAt && <> · {fechaCorta(rat.baseRevisadaAt)}</>}
        </div>
      )}
      {rat.cambio && (
        <div className="aviso aviso-alerta" role="alert">
          La sugerencia cambió a <strong>{BASE_INFO[rat.candidatos[0]].etiqueta}</strong>. La base confirmada no se modificó: confírmala de nuevo si corresponde.
        </div>
      )}
      {aviso && (
        <p className={aviso.tipo === "ok" ? "aviso aviso-ok" : "aviso aviso-error"} role={aviso.tipo === "ok" ? "status" : "alert"}>{aviso.texto}</p>
      )}

      <p className="muted">Elige la base que corresponde a este tratamiento. Las opciones salen de la finalidad y del titular.</p>
      <div className="opciones-base" role="radiogroup" aria-label="Base de licitud">
        {rat.candidatos.map((c) => (
          <label key={c} className={`opcion ${base === c ? "opcion-activa" : ""}`}>
            <input type="radio" name="base" value={c} checked={base === c} disabled={bloqueado || enviando} onChange={() => setBase(c)} />
            <span>
              <strong>{BASE_INFO[c].etiqueta}</strong>
              <small>{BASE_INFO[c].articulo}{c === rat.candidatos[0] && " · sugerida"}</small>
            </span>
          </label>
        ))}
      </div>

      {pendiente && <p className="aviso aviso-alerta">Esta base está pendiente: no se puede confirmar hasta definirla.</p>}

      {base && !pendiente && campos.length > 0 && (
        <div className="rejilla">
          {campos.map((c) => {
            const id = `lic-${c}`;
            if (c === "es_precontractual") {
              return (
                <div key={c} className="campo campo-ancho">
                  <label className="casilla">
                    <input type="checkbox" checked={valor(c) === "si"} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.checked ? "si" : "no" }))} disabled={bloqueado || enviando} />
                    {ETIQUETAS[c]}
                  </label>
                  {errores[c] && <span className="error-campo" role="alert">{errores[c]}</span>}
                </div>
              );
            }
            if (c === "registro_evidencia_ref" && ev) {
              return (
                <SelectorEvidencia key={c} ev={ev} valor={valor(c)} error={errores[c]} disabled={bloqueado || enviando}
                  onChange={(v) => setValores((p) => ({ ...p, [c]: v }))} />
              );
            }
            const control = AREA.has(c) ? (
              <textarea id={id} rows={2} maxLength={maxLongitud(c)} value={valor(c)} disabled={bloqueado || enviando} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.value }))} {...atributosCampo(id, undefined, errores[c])} />
            ) : (
              <input id={id} type={FECHAS.has(c) ? "date" : "text"} maxLength={maxLongitud(c)} value={valor(c)} disabled={bloqueado || enviando} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.value }))} {...atributosCampo(id, undefined, errores[c])} />
            );
            return (
              <CampoFormulario key={c} id={id} etiqueta={ETIQUETAS[c] ?? c} requerido={requeridos.has(c)} marca={requeridos.has(c) ? "*" : null} error={errores[c]} className={AREA.has(c) ? "campo campo-ancho" : "campo"}>
                {control}
              </CampoFormulario>
            );
          })}
        </div>
      )}
      {errores.cat_base_licitud_id && <span className="error-campo" role="alert">{errores.cat_base_licitud_id}</span>}

      {confirmandoReabrir ? (
        <div className="confirmacion" role="group" aria-labelledby="confirmar-reabrir">
          <p id="confirmar-reabrir">
            <strong>¿Reabrir la base de licitud?</strong> Se borran los datos de la prueba que ya guardaste. Tendrás que completarlos y confirmar la base de nuevo.
          </p>
          <div className="acciones">
            <button type="button" className="btn btn-peligro" disabled={enviando} onClick={reabrir}>{enviando ? "Reabriendo…" : "Sí, reabrir"}</button>
            <button type="button" className="btn" disabled={enviando} onClick={() => setConfirmandoReabrir(false)}>Cancelar</button>
          </div>
        </div>
      ) : (
        <div className="acciones">
          {rat.estadoBaseLicitud === "revisado" && (
            <button type="button" className="btn" disabled={bloqueado || enviando} onClick={() => setConfirmandoReabrir(true)}>Reabrir base</button>
          )}
          <button type="button" className="btn btn-primario" disabled={bloqueado || enviando || !base || pendiente} onClick={confirmar}>
            {rat.estadoBaseLicitud === "revisado" ? "Guardar base" : "Confirmar base"}
          </button>
        </div>
      )}
    </div>
  );
}

// Evidencia de la base de consentimiento: el término actual del RAT (se registra al confirmar) o una evidencia VIGENTE.
function SelectorEvidencia({ ev, valor, error, disabled, onChange }: {
  ev: EvidenciasTermino; valor: string; error?: string; disabled: boolean; onChange: (v: string) => void;
}) {
  const otra = ev.evidencias.length > 0 && !ev.actual.registrado;
  const conteo = (c: Partial<Record<string, number>>) =>
    CONTEO.filter(([k]) => c[k]).map(([k, uno, varios]) => `${c[k]} ${c[k] === 1 ? uno : varios}`).join(" · ") || "sin titulares invitados";
  const opcion = (id: string, titulo: ReactNode, detalle: string, termino: string, alterada = false) => (
    <label key={id} className={`opcion ${valor === id ? "opcion-activa" : ""}`}>
      <input type="radio" name="registro_evidencia_ref" value={id} checked={valor === id} disabled={disabled || alterada} aria-invalid={error ? true : undefined} onChange={() => onChange(id)} />
      <span>
        <strong>{titulo}</strong>
        <small>{detalle}</small>
        <details>
          <summary>Ver texto del término</summary>
          <p style={{ whiteSpace: "pre-wrap" }}>{termino}</p>
        </details>
      </span>
    </label>
  );
  return (
    <fieldset className="campo campo-ancho" aria-describedby={error ? "lic-registro_evidencia_ref-error" : undefined}>
      <legend>{ETIQUETAS.registro_evidencia_ref} *</legend>
      <small className="muted">Término de consentimiento que leyó el titular (registrado por el sistema).</small>
      <div className="opciones-base" role="radiogroup" aria-label={ETIQUETAS.registro_evidencia_ref}>
        {!ev.actual.registrado &&
          opcion(TERMINO_VIGENTE, <>Término actual del RAT{otra && " (cambió desde la última versión)"}</>,
            "Se registrará como evidencia al confirmar.", ev.actual.termino)}
        {ev.evidencias.map((e) =>
          opcion(e.id, <>{e.id}{e.alterada && " · ⚠ alterada"}</>,
            `vigente · ${fechaCorta(e.fecha)} · ${e.alterada ? "el texto no coincide con su hash: no se puede usar" : conteo(e.conteo)}`,
            e.termino, e.alterada))}
      </div>
      {error && <span id="lic-registro_evidencia_ref-error" className="error-campo" role="alert">{error}</span>}
    </fieldset>
  );
}
