"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { BASE_INFO, CAMPOS_SUBTABLA, SUBTABLA_DE_BASE, type Base, type Subtabla } from "@/modules/rat/licitud-reglas";

// Etiquetas de la prueba que pide cada base (02-modelo-bd.md §2).
const ETIQUETAS: Record<string, string> = {
  formaObtencion: "¿Cómo se obtuvo el consentimiento?",
  evidenciaRef: "Dónde está la evidencia (documento, versión, ubicación)",
  fechaObtencion: "Fecha de obtención",
  canalRevocacion: "Cómo puede revocarlo el titular",
  interesInvocado: "Interés que se invoca",
  ponderacionRef: "Dónde está la ponderación (documento)",
  resultadoPonderacion: "Resultado de la ponderación",
  mecanismoOposicion: "Cómo puede oponerse el titular",
  fechaPonderacion: "Fecha de la ponderación",
  contratoRef: "Contrato o acuerdo que respalda el tratamiento",
  esPrecontractual: "Es una medida precontractual (a solicitud del titular)",
  normaRef: "Norma y artículo (ej. Código Tributario art. 17)",
  causalArt16: "Causal del artículo 16",
  consentiente: "Quién consiente (padres o representante)",
  verificacionEdadMetodo: "Cómo se verificó la edad",
};
const FECHAS = new Set(["fechaObtencion", "fechaPonderacion"]);
const AREA = new Set(["formaObtencion", "interesInvocado", "resultadoPonderacion", "mecanismoOposicion", "verificacionEdadMetodo", "causalArt16", "normaRef", "contratoRef", "ponderacionRef", "canalRevocacion", "evidenciaRef"]);

export type PanelLicitud = {
  ratId: string;
  estadoRegistro: string;
  estadoBaseLicitud: "SUGERIDO" | "REVISADO";
  baseLicitudConfirmada: Base | null;
  baseRevisadaPor: string | null;
  baseRevisadaAt: string | null;
  candidatos: Base[];
  cambio: boolean;
  licitud: Record<string, unknown> | null;
};

// Valor inicial de un campo de la subtabla (fechas como YYYY-MM-DD, booleanos como Sí/No).
function inicial(licitud: Record<string, unknown> | null, campo: string): string {
  const v = licitud?.[campo];
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (typeof v === "boolean") return v ? "si" : "no";
  return String(v);
}

export function BaseLicitudPanel({ rat }: { rat: PanelLicitud }) {
  const router = useRouter();
  const bloqueado = rat.estadoRegistro === "DESACTIVADO";
  const [base, setBase] = useState<Base | "">(rat.estadoBaseLicitud === "REVISADO" && rat.baseLicitudConfirmada ? rat.baseLicitudConfirmada : (rat.candidatos[0] ?? ""));
  const [valores, setValores] = useState<Record<string, string>>({});
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const [enviando, setEnviando] = useState(false);

  const sub: Subtabla | null = base ? SUBTABLA_DE_BASE[base] : null;
  const campos = sub ? [...CAMPOS_SUBTABLA[sub].requeridos, ...CAMPOS_SUBTABLA[sub].opcionales] : [];
  const requeridos = new Set(sub ? CAMPOS_SUBTABLA[sub].requeridos : []);
  const valor = (c: string) => valores[c] ?? inicial(rat.estadoBaseLicitud === "REVISADO" && base === rat.baseLicitudConfirmada ? rat.licitud : null, c);
  const pendiente = base ? BASE_INFO[base].pendiente : false;

  async function confirmar() {
    if (!base) return;
    setEnviando(true);
    setErrores({});
    setAviso("");
    const licitud = Object.fromEntries(campos.map((c) => [c, c === "esPrecontractual" ? valor(c) === "si" : valor(c)]));
    const r = await fetch(`/api/v1/rat/${rat.ratId}/base-licitud`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ base, licitud }),
    });
    setEnviando(false);
    const data = await r.json();
    if (!r.ok) {
      setErrores(data.errors ?? {});
      setAviso(data.error ?? "No se pudo confirmar la base");
      return;
    }
    setAviso("Base confirmada");
    setValores({});
    router.refresh();
  }

  async function reabrir() {
    setEnviando(true);
    setAviso("");
    const r = await fetch(`/api/v1/rat/${rat.ratId}/base-licitud`, { method: "DELETE" });
    setEnviando(false);
    if (!r.ok) {
      setAviso((await r.json()).error ?? "No se pudo reabrir");
      return;
    }
    setValores({});
    router.refresh();
  }

  if (rat.candidatos.length === 0) {
    return <p className="muted">Elige finalidad, titular y categoría de dato para ver la base sugerida.</p>;
  }

  return (
    <div className="base-panel">
      {rat.estadoBaseLicitud === "REVISADO" && rat.baseLicitudConfirmada && (
        <div className="aviso aviso-ok" role="status">
          <strong>Base confirmada:</strong> {BASE_INFO[rat.baseLicitudConfirmada].etiqueta} ({BASE_INFO[rat.baseLicitudConfirmada].articulo})
          {rat.baseRevisadaPor && <> · por {rat.baseRevisadaPor}</>}
          {rat.baseRevisadaAt && <> · {new Date(rat.baseRevisadaAt).toLocaleDateString("es-CL")}</>}
        </div>
      )}
      {rat.cambio && (
        <div className="aviso aviso-alerta" role="alert">
          La sugerencia cambió a <strong>{BASE_INFO[rat.candidatos[0]].etiqueta}</strong>. La base confirmada no se modificó: confírmala de nuevo si corresponde.
        </div>
      )}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}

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
          {campos.map((c) => (
            <div key={c} className={AREA.has(c) ? "campo campo-ancho" : "campo"}>
              {c === "esPrecontractual" ? (
                <label className="casilla">
                  <input type="checkbox" checked={valor(c) === "si"} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.checked ? "si" : "no" }))} disabled={bloqueado || enviando} />
                  {ETIQUETAS[c]}
                </label>
              ) : (
                <>
                  <label htmlFor={`lic-${c}`}>
                    {ETIQUETAS[c] ?? c}{requeridos.has(c) && <span className="obligatorio"> *</span>}
                  </label>
                  {AREA.has(c) ? (
                    <textarea id={`lic-${c}`} rows={2} value={valor(c)} disabled={bloqueado || enviando} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.value }))} />
                  ) : (
                    <input id={`lic-${c}`} type={FECHAS.has(c) ? "date" : "text"} value={valor(c)} disabled={bloqueado || enviando} onChange={(e) => setValores((p) => ({ ...p, [c]: e.target.value }))} />
                  )}
                </>
              )}
              {errores[c] && <span className="error-campo" role="alert">{errores[c]}</span>}
            </div>
          ))}
        </div>
      )}
      {errores.baseLicitudConfirmada && <span className="error-campo" role="alert">{errores.baseLicitudConfirmada}</span>}

      <div className="acciones">
        {rat.estadoBaseLicitud === "REVISADO" && (
          <button type="button" className="btn" disabled={bloqueado || enviando} onClick={reabrir}>Reabrir base</button>
        )}
        <button type="button" className="btn btn-primario" disabled={bloqueado || enviando || !base || pendiente} onClick={confirmar}>
          {rat.estadoBaseLicitud === "REVISADO" ? "Guardar base" : "Confirmar base"}
        </button>
      </div>
    </div>
  );
}
