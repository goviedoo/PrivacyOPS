"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { DEMO, DEMO_INCIDENTE } from "@/lib/demo";
import estilos from "./incidentes.module.css";

type Rat = { tratamiento_id: string; actividad_tratamiento: string };

// Campos de HU-24 criterio 1: id, etiqueta, área de texto y largo máximo (columnas de incidente_sys).
const CAMPOS: { id: string; etiqueta: string; largo?: boolean; max: number; ayuda?: string }[] = [
  { id: "tipo", etiqueta: "Tipo o naturaleza de la vulneración", max: 120 },
  { id: "origen", etiqueta: "Origen", max: 120, ayuda: "Por ejemplo: externo, interno, proveedor." },
  { id: "sistemas_afectados", etiqueta: "Sistemas o componentes afectados", max: 255 },
  { id: "alcance", etiqueta: "Alcance y volumen estimado", max: 255 },
  { id: "punto_contacto", etiqueta: "Punto de contacto", max: 255 },
  { id: "descripcion", etiqueta: "Descripción", largo: true, max: 5000 },
  { id: "consecuencias", etiqueta: "Consecuencias estimadas", largo: true, max: 5000 },
  { id: "medidas_inmediatas", etiqueta: "Medidas inmediatas adoptadas", largo: true, max: 5000 },
];

const SIN_ERRORES: Record<string, string> = {};

// Alta por la API (POST /api/v1/incidentes). Con errores, lo ingresado se conserva (estado controlado, HU-24 criterio 5).
export function FormularioIncidente({ rats }: { rats: Rat[] }) {
  const router = useRouter();
  const [valores, setValores] = useState<Record<string, string>>(DEMO ? DEMO_INCIDENTE.valores : {});
  const [fecha, setFecha] = useState(DEMO ? DEMO_INCIDENTE.fecha_hora : "");
  const [vinculados, setVinculados] = useState<string[]>(DEMO ? rats.slice(-1).map((r) => r.tratamiento_id) : []);
  const [errores, setErrores] = useState(SIN_ERRORES);
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoErrores<HTMLFormElement>(errores);

  async function enviar(e: React.FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setGeneral("");
    try {
      // datetime-local no lleva zona: se interpreta en la hora del navegador y viaja como instante ISO.
      const fecha_hora = fecha ? new Date(fecha).toISOString() : "";
      const r = await enviarJson("/api/v1/incidentes", "POST", { ...valores, fecha_hora, rats: vinculados });
      if (r.ok) {
        router.push(`/panel/incidentes/${(r.data as { incidente_sys_id: string }).incidente_sys_id}`);
        return;
      }
      const data = erroresDe(r.data);
      setErrores(data.errors ?? {});
      setGeneral(data.errors ? "Revisa los campos marcados." : (data.error ?? "No se pudo guardar. Intenta nuevamente."));
    } finally {
      setEnviando(false);
    }
  }

  const alternar = (id: string) => setVinculados((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));

  return (
    <form ref={formulario} onSubmit={enviar} noValidate>
      {general && <p className="aviso aviso-error" role="alert">{general}</p>}
      <div className="rejilla">
        <CampoFormulario id="fecha_hora" etiqueta="Fecha y hora de detección" requerido error={errores.fecha_hora}>
          <input id="fecha_hora" type="datetime-local" required value={fecha} onChange={(e) => setFecha(e.target.value)}
            {...atributosCampo("fecha_hora", undefined, errores.fecha_hora)} />
        </CampoFormulario>
        {CAMPOS.map((c) => {
          const props = {
            id: c.id,
            required: true,
            maxLength: c.max,
            value: valores[c.id] ?? "",
            onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setValores((v) => ({ ...v, [c.id]: e.target.value })),
            ...atributosCampo(c.id, c.ayuda, errores[c.id]),
          };
          return (
            <CampoFormulario key={c.id} id={c.id} etiqueta={c.etiqueta} requerido ayuda={c.ayuda} error={errores[c.id]} className={c.largo ? "campo campo-ancho" : "campo"}>
              {c.largo ? <textarea rows={3} {...props} /> : <input {...props} />}
            </CampoFormulario>
          );
        })}
        <fieldset className={`campo campo-ancho ${estilos.grupo}`} aria-describedby={errores.rats ? "rats-error" : "rats-ayuda"}>
          <legend>RAT afectados <span className="marca-requerido">opcional</span></legend>
          <span id="rats-ayuda" className="ayuda">Si no se conoce el tratamiento afectado, guarda el incidente sin vínculo.</span>
          {rats.length === 0 ? (
            <p className="muted">No hay RAT registrados.</p>
          ) : (
            <div className={estilos.listaRat}>
              {rats.map((r) => (
                <label key={r.tratamiento_id} className="casilla">
                  <input type="checkbox" checked={vinculados.includes(r.tratamiento_id)} onChange={() => alternar(r.tratamiento_id)} />
                  {r.tratamiento_id} · {r.actividad_tratamiento}
                </label>
              ))}
            </div>
          )}
          {errores.rats && <span id="rats-error" className="error-campo" role="alert">{errores.rats}</span>}
        </fieldset>
      </div>
      <div className="acciones">
        <button className="btn btn-primario" type="submit" disabled={enviando}>{enviando ? "Guardando…" : "Registrar incidente"}</button>
        <Link className="btn" href="/panel/incidentes">Cancelar</Link>
      </div>
    </form>
  );
}
