"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useMemo, useState, type FormEvent } from "react";
import type { Catalogos } from "@/modules/rat/catalogos";
import { BASE_INFO, sugerirBase, type Base } from "@/modules/rat/licitud-reglas";
import { ESTADO } from "@/modules/rat/dominios";
import { LONGITUD_RAT } from "@/modules/rat/longitudes";
import { BaseLicitudPanel, type PanelLicitud } from "./base-licitud-panel";
import { ETIQUETA_ENTRADA, marca, pasos, type CampoDef } from "./pasos-rat";
import { AYUDA_CAMPOS } from "./ayuda-campos";
import { InfoCampo } from "../../_components/info-campo";
import type { RatCliente } from "./rat-cliente";
import { Icono } from "../../../_components/iconos";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { EstadoRatBadge } from "../../_components/insignias";
import type { ResultadoAccion } from "@/lib/acciones";
import { DEMO, DEMO_RAT } from "@/lib/demo";
import { actualizarRatAccion, crearRatAccion } from "../actions";

// Transiciones de estado: a = destino; v = variante visual (primario avanza, peligro desactiva, sin variante devuelve).
const TRANSICIONES: Record<string, { a: string; texto: string; v: string }[]> = {
  [ESTADO.BORRADOR]: [{ a: ESTADO.EN_REVISION, texto: "Enviar a revisión", v: "btn-primario" }],
  [ESTADO.EN_REVISION]: [{ a: ESTADO.VALIDADO, texto: "Validar", v: "btn-primario" }, { a: ESTADO.BORRADOR, texto: "Devolver a borrador", v: "" }],
  [ESTADO.VALIDADO]: [{ a: ESTADO.DADO_DE_BAJA, texto: "Dar de baja", v: "btn-peligro" }],
  [ESTADO.DADO_DE_BAJA]: [],
};

// Vacío → null (el dominio marca los obligatorios). Los códigos de catálogo ya son texto.
function construir(valores: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(valores)) {
    const t = v.trim();
    out[k] = t === "" ? null : t;
  }
  return out;
}

type CampoProps = { c: CampoDef; valor: string; error?: string; disabled: boolean; onChange: (nombre: string, valor: string) => void };

// Campo de un paso. Memoizado: al teclear en un campo no se re-renderizan los demás (rerender-memo).
const CampoRat = memo(function CampoRat({ c, valor, error, disabled, onChange }: CampoProps) {
  const id = `f-${c.name}`;
  const m = marca(c.name);
  const limite = LONGITUD_RAT[c.name];
  const maxLength = typeof limite === "number" ? limite : undefined;
  const cambio = (v: string) => onChange(c.name, v);
  const attrs = atributosCampo(id, c.ayuda, error);
  const control =
    c.tipo === "area" ? (
      <textarea id={id} name={c.name} rows={3} maxLength={maxLength} value={valor} disabled={disabled} onChange={(e) => cambio(e.target.value)} {...attrs} />
    ) : c.tipo === "select" ? (
      <select id={id} name={c.name} value={valor} disabled={disabled} onChange={(e) => cambio(e.target.value)} {...attrs}>
        <option value="">— elegir —</option>
        {c.opciones?.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    ) : (
      <input id={id} name={c.name} type={c.tipo === "fecha" ? "date" : "text"} maxLength={maxLength} value={valor} disabled={disabled} onChange={(e) => cambio(e.target.value)} {...attrs} />
    );
  const entrada = c.entradaLicitud;
  const info = AYUDA_CAMPOS[c.name];
  return (
    <CampoFormulario
      id={id}
      etiqueta={c.label}
      requerido={false}
      marca={m ? `· ${m}` : null}
      ayuda={c.ayuda}
      error={error}
      className={`${c.tipo === "area" ? "campo campo-ancho" : "campo"}${entrada ? " campo-licitud" : ""}${info ? " campo-con-info" : ""}`}
      extra={
        <>
          {info && <InfoCampo id={id} etiqueta={c.label} ayuda={info} />}
          {entrada && <span className="etiqueta-entrada">{ETIQUETA_ENTRADA[entrada]}</span>}
        </>
      }
    >
      {control}
    </CampoFormulario>
  );
});

// Sugerencia en vivo para un RAT aún no guardado: mismo motor que el servidor (licitud-reglas.ts).
function SugerenciaVivo({ candidatos }: { candidatos: Base[] }) {
  if (candidatos.length === 0) {
    return <p className="muted">Elige finalidad, titular y categoría de dato para ver la base sugerida.</p>;
  }
  return (
    <div className="sugerencia-viva">
      <p className="muted">La base sugerida se guarda al crear el RAT. Después podrás confirmarla en esta misma pantalla.</p>
      <ol>
        {candidatos.map((c, i) => (
          <li key={c}>
            <strong>{BASE_INFO[c].etiqueta}</strong> <small>{BASE_INFO[c].articulo}</small>
            {i === 0 && <span className="badge badge-info"> sugerida</span>}
          </li>
        ))}
      </ol>
    </div>
  );
}

type Aviso = { tipo: "" | "ok" | "error"; texto: string };

export function FormularioRat({ catalogos, rat }: { catalogos: Catalogos; rat?: RatCliente }) {
  const router = useRouter();
  const lista = useMemo(() => pasos(catalogos), [catalogos]);
  const campos = useMemo(() => lista.flatMap((p) => p.campos), [lista]);
  // Campos que el formulario muestra: los de los pasos y el motivo de la transición.
  const visibles = useMemo(() => new Set<string>([...campos.map((c) => c.name), "motivo"]), [campos]);
  // Estado local: tras un error los valores ingresados se conservan.
  const [valores, setValores] = useState<Record<string, string>>(() => Object.fromEntries(campos.map((c) => [c.name, (rat ? rat.valores[c.name] : DEMO ? DEMO_RAT[c.name] : undefined) ?? ""])));
  const [paso, setPaso] = useState(0);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<Aviso>({ tipo: "", texto: "" });
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoErrores<HTMLFormElement>(errores);
  const bloqueado = rat?.estado_registro === ESTADO.DADO_DE_BAJA;

  const cambiarValor = useCallback((nombre: string, v: string) => setValores((prev) => ({ ...prev, [nombre]: v })), []);

  // Sugerencia en vivo (solo para RAT nuevo): se recalcula con lo que el usuario va eligiendo.
  const candidatosVivos = useMemo<Base[]>(() => {
    const f = catalogos.finalidades.find((x) => x.cat_finalidad_id === valores.cat_finalidad_id);
    const t = catalogos.categoriasTitular.find((x) => x.cat_categoria_titular_id === valores.cat_categoria_titular_id);
    const d = catalogos.categoriasDato.find((x) => x.cat_categoria_dato_id === valores.categoria_dato_max_id);
    if (!t || !d) return [];
    return sugerirBase({
      finalidad: f ? { nombre: f.nombre, admiteExcepcionSensible: f.admite_excepcion_sensible, bases: f.bases as Base[] } : null,
      titular: { vulnerable: t.es_vulnerable },
      categoriaDato: { tipo: d.tipo },
    });
  }, [catalogos, valores.cat_finalidad_id, valores.cat_categoria_titular_id, valores.categoria_dato_max_id]);

  const pasoConError = (i: number) => lista[i].campos.some((c) => errores[c.name]);

  // Muestra un error de guardado o transición: errores por campo, aviso general y salto al primer paso con error.
  function mostrarError(r: Extract<ResultadoAccion, { ok: false }>) {
    const porCampo = r.errores ?? {};
    setErrores(porCampo);
    // Solo "Revisa los campos marcados" si el error se ve en algún campo; si no (p. ej. cat_base_licitud_id), va el mensaje del servidor.
    const hayVisible = Object.keys(porCampo).some((k) => visibles.has(k));
    setAviso({ tipo: "error", texto: hayVisible ? "Revisa los campos marcados" : (r.error ?? "No se pudo guardar") });
    if (hayVisible) {
      // Lleva al primer paso que tenga un error.
      const primero = lista.findIndex((p) => p.campos.some((c) => porCampo[c.name]));
      if (primero >= 0) setPaso(primero);
    }
  }

  // Transiciones de estado (REST, como antes). Error → mostrarError; ok → devuelve el JSON. Siempre desbloquea (finally).
  async function enviar(url: string, metodo: "PATCH", cuerpo: unknown): Promise<Record<string, unknown> | null> {
    setEnviando(true);
    setErrores({});
    setAviso({ tipo: "", texto: "" });
    try {
      const r = await enviarJson(url, metodo, cuerpo);
      if (r.ok) return (r.data ?? {}) as Record<string, unknown>;
      const data = erroresDe(r.data);
      mostrarError({ ok: false, error: data.error, errores: data.errors });
      return null;
    } finally {
      setEnviando(false);
    }
  }

  // Guardado por Server Action, llamada directa: el cuerpo sale del estado porque el formulario multipaso solo tiene
  // en el DOM el paso visible. Alta: la acción redirige a la ficha, así que el botón queda bloqueado hasta cambiar de página.
  // Edición: ok y aviso en esta misma pantalla (la acción revalida la ficha).
  async function guardar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = construir(valores);
    setErrores({});
    setAviso({ tipo: "", texto: "" });
    if (rat) {
      setEnviando(true);
      try {
        const r = await actualizarRatAccion(rat.tratamiento_id, datos);
        if (r.ok) setAviso({ tipo: "ok", texto: "Cambios guardados" });
        else mostrarError(r);
      } finally {
        setEnviando(false);
      }
      return;
    }
    setEnviando(true);
    let navegando = true;
    try {
      const r = await crearRatAccion(datos);
      navegando = false; // solo vuelve si hubo error: si no, la acción ya redirigió
      if (!r.ok) mostrarError(r);
    } finally {
      if (!navegando) setEnviando(false);
    }
  }

  async function transicionar(a: string) {
    if (!rat) return;
    if (await enviar(`/api/v1/rat/${rat.tratamiento_id}/estado`, "PATCH", { a, motivo })) {
      setMotivo("");
      setAviso({ tipo: "ok", texto: "Estado actualizado" });
      router.refresh();
    }
  }

  const actual = lista[paso];
  const panel = useMemo<PanelLicitud | null>(
    () =>
      rat
        ? {
            ratId: rat.tratamiento_id,
            estadoRegistro: rat.estado_registro,
            estadoBaseLicitud: rat.estado_base_licitud as "sugerido" | "revisado",
            baseLicitudConfirmada: rat.cat_base_licitud_id as Base,
            baseRevisadaPor: rat.base_revisada_por,
            baseRevisadaAt: rat.base_revisada_at,
            candidatos: rat.sugerenciaBase.candidatos,
            cambio: rat.sugerenciaBase.cambio,
            licitud: rat.licitud,
          }
        : null,
    [rat],
  );

  return (
    <form ref={formulario} onSubmit={guardar}>
      {rat && (
        <div className="barra-estado">
          <EstadoRatBadge estado={rat.estado_registro} />
          <span className="badge">Revisión: {rat.estadoRevision}</span>
          <span className={rat.estado_base_licitud === "revisado" ? "badge badge-exito" : "badge badge-advertencia"}>Base: {rat.estado_base_licitud === "revisado" ? "confirmada" : "sugerida"}</span>
          <div className="progreso" title="Completitud del registro">
            <span>Completitud</span>
            <div className="progreso-barra"><span style={{ width: `${rat.completitud}%` }} /></div>
            <span>{rat.completitud}%</span>
          </div>
        </div>
      )}
      {aviso.texto && (
        <p className={aviso.tipo === "error" ? "aviso aviso-error" : "aviso aviso-ok"} role={aviso.tipo === "error" ? "alert" : "status"}>
          {aviso.texto}
        </p>
      )}

      <nav className="pasos" aria-label="Pasos del registro">
        {lista.map((p, i) => (
          <button
            key={p.titulo}
            type="button"
            className={`paso ${i === paso ? "paso-activo" : ""} ${i < paso ? "paso-hecho" : ""} ${pasoConError(i) ? "paso-error" : ""}`}
            aria-current={i === paso ? "step" : undefined}
            onClick={() => setPaso(i)}
          >
            <span className="paso-num">{i + 1}</span> <span>{p.titulo}</span>
          </button>
        ))}
      </nav>

      <fieldset disabled={bloqueado || enviando}>
        <section className="tarjeta">
          <div className="cabecera-paso">
            <span className="paso-contador">Paso {paso + 1} de {lista.length}</span>
            <div>
              <h2>{actual.titulo}</h2>
              <p className="muted">{actual.intro}</p>
            </div>
          </div>
          <div className="rejilla">
            {actual.campos.map((c) => (
              <CampoRat
                key={c.name}
                c={c}
                valor={valores[c.name] ?? ""}
                error={errores[c.name]}
                disabled={bloqueado || enviando}
                onChange={cambiarValor}
              />
            ))}
          </div>
          {actual.sugerencia && (
            <div className="bloque-licitud">
              <h3><Icono nombre="balanza" /> Base de licitud</h3>
              {panel ? <BaseLicitudPanel rat={panel} /> : <SugerenciaVivo candidatos={candidatosVivos} />}
            </div>
          )}
        </section>

        <div className="navegacion">
          <button type="button" className="btn" disabled={paso === 0} onClick={() => setPaso((x) => x - 1)}><Icono nombre="izquierda" /> Anterior</button>
          <div className="derecha">
            <button className="btn"><Icono nombre="guardar" /> {rat ? "Guardar cambios" : "Crear tratamiento"}</button>
            {paso < lista.length - 1 ? (
              <button type="button" className="btn btn-primario" onClick={() => setPaso((x) => x + 1)}>Siguiente <Icono nombre="derecha" /></button>
            ) : null}
          </div>
        </div>
      </fieldset>

      {rat && (TRANSICIONES[rat.estado_registro]?.length ?? 0) > 0 && (
        <section className="tarjeta">
          <h2>Estado del registro</h2>
          <p className="muted">Para enviar a revisión o validar, completa los campos marcados y confirma la base de licitud.</p>
          <CampoFormulario id="f-motivo" etiqueta="Motivo" requerido={false} marca="(obligatorio para devolver o dar de baja)" error={errores.motivo} className="campo campo-ancho">
            <textarea id="f-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} {...atributosCampo("f-motivo", undefined, errores.motivo)} />
          </CampoFormulario>
          {/* Errores de la base de licitud (p. ej. "Confirma la base antes de validar"): no pertenecen a ningún campo de los pasos. */}
          {errores.cat_base_licitud_id && <p className="error-campo" role="alert">{errores.cat_base_licitud_id}</p>}
          <div className="acciones">
            {TRANSICIONES[rat.estado_registro].map((t) => (
              <button key={t.a} type="button" className={`btn ${t.v}`} disabled={enviando} onClick={() => transicionar(t.a)}>
                {t.texto}
              </button>
            ))}
          </div>
        </section>
      )}
    </form>
  );
}
