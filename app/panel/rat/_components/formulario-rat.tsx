"use client";

import { useRouter } from "next/navigation";
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type FormEvent, type SyntheticEvent } from "react";
import type { Catalogos } from "@/modules/rat/catalogos";
import { BASE_INFO, sugerirBase, type Base } from "@/modules/rat/licitud-reglas";
import { ESTADO, type EstadoRegistro } from "@/modules/rat/dominios";
import { LONGITUD_RAT } from "@/modules/rat/longitudes";
import { campoOculto, esTipoSensible, limpiezaCondicional, motivosEipd, type ContextoCondicional } from "@/modules/rat/condicionales";
import { COLUMNAS_NO_NULAS } from "@/modules/rat/requeridos";
import { validarRat } from "@/modules/rat/validation";
import { estadoAlEditar } from "@/modules/rat/state-machine";
import { BaseLicitudPanel, type EvidenciasTermino, type PanelLicitud } from "./base-licitud-panel";
import { ETIQUETA_ENTRADA, completitudPaso, marca, pasos, reglasCondicionales, type CampoDef, type CompletitudPaso } from "./pasos-rat";
import { AYUDA_CAMPOS } from "./ayuda-campos";
import { InfoCampo } from "../../_components/info-campo";
import type { RatCliente } from "./rat-cliente";
import { Icono } from "../../../_components/iconos";
import { CampoFormulario, atributosCampo, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { EstadoRatBadge, VencimientoRatBadge } from "../../_components/insignias";
import { detalleVencimiento } from "../../_components/texto";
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

type CampoProps = {
  c: CampoDef;
  valor: string;
  error?: string;
  disabled: boolean;
  onChange: (nombre: string, valor: string) => void;
  // Obligatorio por una regla condicional (condicionales.ts), según las respuestas actuales.
  requeridoCondicional?: boolean;
  // Nota en vivo bajo el control (p. ej. por qué la EIPD es obligatoria). Texto, para no romper el memo.
  nota?: string;
  // Estado contra el que valida el guardado: decide qué campos se marcan "obligatorio" (pasos-rat.ts, marca).
  destino: EstadoRegistro;
};

// Selecciones NOT NULL: el servidor ignora un null y conserva lo guardado, así que, con valor, no se ofrece "— elegir —"
// (el cliente vería vacío y el servidor seguiría usando el valor anterior).
const SIN_VACIO = new Set<string>(COLUMNAS_NO_NULAS);

// Campo de un paso. Memoizado: al teclear en un campo no se re-renderizan los demás (rerender-memo).
const CampoRat = memo(function CampoRat({ c, valor, error, disabled, onChange, requeridoCondicional, nota, destino }: CampoProps) {
  const id = `f-${c.name}`;
  const m = marca(c.name, destino) ?? (requeridoCondicional ? "obligatorio" : null);
  const limite = LONGITUD_RAT[c.name];
  const maxLength = typeof limite === "number" ? limite : undefined;
  const cambio = (v: string) => onChange(c.name, v);
  const attrs = atributosCampo(id, c.ayuda, error);
  // La nota se suma a aria-describedby: el lector de pantalla también oye el motivo.
  const idNota = `${id}-nota`;
  if (nota) attrs["aria-describedby"] = [attrs["aria-describedby"], idNota].filter(Boolean).join(" ");
  const control =
    c.tipo === "area" ? (
      <textarea id={id} name={c.name} rows={3} maxLength={maxLength} value={valor} disabled={disabled} onChange={(e) => cambio(e.target.value)} {...attrs} />
    ) : c.tipo === "select" ? (
      <select id={id} name={c.name} value={valor} disabled={disabled} onChange={(e) => cambio(e.target.value)} {...attrs}>
        {!(SIN_VACIO.has(c.name) && valor !== "") && <option value="">— elegir —</option>}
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
      {nota && <p id={idNota} className="aviso aviso-compacto nota-condicional">{nota}</p>}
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

// Debe coincidir con la media query de globals.css que activa el scroll interno del paso (CSS no admite var() en
// una media query, así que el texto va en ambos lados).
const MEDIA_SCROLL_INTERNO = "(min-width: 56.3125rem) and (min-height: 34rem)";

// ¿Está activo el scroll interno del paso? Un solo valor para todo el formulario; en el servidor, false.
function suscribirScrollInterno(avisar: () => void) {
  const mq = window.matchMedia(MEDIA_SCROLL_INTERNO);
  mq.addEventListener("change", avisar);
  return () => mq.removeEventListener("change", avisar);
}
const useScrollInterno = () =>
  useSyncExternalStore(suscribirScrollInterno, () => window.matchMedia(MEDIA_SCROLL_INTERNO).matches, () => false);

// Barra de avance del paso, fija al pie de la tarjeta (fuera del área con scroll). Es una ayuda para llenar el paso: no
// reemplaza la completitud del registro (vigencia.ts), que mide otra cosa.
function BarraPaso({ avance, paso }: { avance: CompletitudPaso; paso: number }) {
  const { requeridos, requeridosCompletos, opcionales, opcionalesCompletos, completo, pendientes, pct } = avance;
  const texto = completo ? "Sección completa" : `${requeridosCompletos} de ${requeridos} obligatorios completos`;
  const notaPendientes = completo && pendientes > 0 ? "con respuestas pendientes" : "";
  return (
    <div className={`paso-avance${completo ? " paso-avance-completo" : ""}`}>
      <p className="paso-avance-texto">
        {completo && <Icono nombre="check" />}
        <strong>{texto}</strong>{" "}
        {notaPendientes && <span className="paso-avance-pendientes">· {notaPendientes}</span>}{" "}
        {opcionales > 0 && (
          <span className="paso-avance-opcionales">
            {completo ? `Opcionales: ${opcionalesCompletos} de ${opcionales}` : `y ${opcionalesCompletos} de ${opcionales} opcionales`}
          </span>
        )}
      </p>
      {/* Solo se anuncia un cambio de avance dentro del mismo paso: al cambiar de paso la región se monta de nuevo
          (key) con el texto ya puesto, que no se lee; el título del paso ya se anuncia con el foco. */}
      <span key={paso} className="sr-only" aria-live="polite">{texto}</span>
      <div
        className="paso-avance-barra"
        role="progressbar"
        aria-label="Obligatorios completos de esta sección"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={pct}
        aria-valuetext={notaPendientes ? `${texto}, ${notaPendientes}` : texto}
      >
        <span style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function FormularioRat({ catalogos, rat, evidencias = null }: { catalogos: Catalogos; rat?: RatCliente; evidencias?: EvidenciasTermino | null }) {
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
  const navPasos = useRef<HTMLElement>(null);
  const cuerpo = useRef<HTMLDivElement>(null);
  const tituloPaso = useRef<HTMLHeadingElement>(null);
  // Paso al que el usuario pidió ir (Anterior, Siguiente o un botón de sección): solo ese cambio sube la vista y mueve el
  // foco al título. El salto al primer error no: ahí manda el foco en el campo con error (useFocoErrores).
  const subirA = useRef<number | null>(null);
  const bloqueado = rat?.estado_registro === ESTADO.DADO_DE_BAJA;
  // Estado contra el que valida el guardado (el mismo que usa guardar): marcas y barra exigen lo mismo que validarRat.
  const destino: EstadoRegistro = rat && !bloqueado ? estadoAlEditar(rat.estado_registro as EstadoRegistro) : ESTADO.BORRADOR;

  // Al responder "No", se vacían sus campos dependientes (ocultos): volver a "Sí" no debe recuperar datos que no se guardarán.
  const cambiarValor = useCallback((nombre: string, v: string) => {
    const vaciar = Object.fromEntries(Object.keys(limpiezaCondicional({ [nombre]: v })).map((k) => [k, ""]));
    setValores((prev) => ({ ...prev, ...vaciar, [nombre]: v }));
  }, []);

  // Reglas condicionales (HU-15 c4) con la misma lógica que el servidor. El "dato sensible" sale del catálogo recibido.
  const contexto = useMemo<ContextoCondicional>(() => {
    const d = catalogos.categoriasDato.find((x) => x.cat_categoria_dato_id === valores.categoria_dato_max_id);
    return { categoriaSensible: esTipoSensible(d?.tipo) };
  }, [catalogos, valores.categoria_dato_max_id]);
  // Una sola vez por (valores, contexto): marcan los campos y alimentan la completitud de todos los pasos.
  const reglas = useMemo(() => reglasCondicionales(valores, contexto), [valores, contexto]);
  const motivos = motivosEipd(valores, contexto);
  const notaEipd = motivos.length ? `Obligatoria porque ${motivos.join("; ")}. Indica la referencia o justifica por qué no aplica.` : undefined;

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
  // Avance de cada paso, en vivo: alimenta la barra del pie y la marca de cada botón de sección.
  const avances = useMemo(() => lista.map((p) => completitudPaso(p.campos, valores, reglas, destino)), [lista, valores, reglas, destino]);

  // La ventana sube: con scroll interno, hasta dejar los botones de sección bajo la barra superior; sin él (teléfono o
  // ventana baja), hasta el título del paso, para no dejar los campos bajo los cinco botones apilados. Las dos posiciones
  // usan scroll-margin-top (CSS). El área de campos vuelve arriba y el foco pasa al título, que anuncia el lector de pantalla.
  const scrollInterno = useScrollInterno();
  const subirAlPaso = useCallback(() => {
    const reducido = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    cuerpo.current?.scrollTo({ top: 0 });
    (scrollInterno ? navPasos.current : tituloPaso.current)?.scrollIntoView({ block: "start", behavior: reducido ? "auto" : "smooth" });
    tituloPaso.current?.focus({ preventScroll: true });
  }, [scrollInterno]);

  function irAPaso(i: number) {
    if (i === paso) {
      // Sin cambio de paso el efecto no corre: se sube directo.
      subirA.current = null;
      subirAlPaso();
      return;
    }
    subirA.current = i;
    setPaso(i);
  }

  useEffect(() => {
    if (subirA.current !== paso) return;
    subirA.current = null;
    subirAlPaso();
  }, [paso, subirAlPaso]);

  // Tras un error, useFocoErrores ya enfocó el primer campo marcado (el navegador lo trae a la vista justo al borde).
  // Con scroll interno, el campo completo (etiqueta, control y mensaje) se deja arriba del área para que el error se lea.
  useEffect(() => {
    const el = cuerpo.current;
    if (!el || Object.keys(errores).length === 0 || el.scrollHeight <= el.clientHeight) return;
    const campo = el.querySelector('[aria-invalid="true"]')?.closest(".campo");
    if (!campo) return;
    el.scrollTop += campo.getBoundingClientRect().top - el.getBoundingClientRect().top - 16;
  }, [errores]);

  // Alto real de los botones de sección (cambia con el ancho: 5, 3 o 1 columna). El CSS lo resta al alto del área de campos.
  useEffect(() => {
    const nav = navPasos.current;
    const form = formulario.current;
    if (!nav || !form) return;
    const medir = () => form.style.setProperty("--alto-pasos", `${nav.offsetHeight}px`);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(nav);
    return () => ro.disconnect();
  }, [formulario]);

  // El globo de ayuda ("?") se abre hacia arriba si abajo no cabe dentro del área de campos (si no, el scroll lo recorta).
  const orientarAyuda = useCallback((e: SyntheticEvent) => {
    const info = (e.target as Element).closest?.(".info-campo");
    const globo = info?.querySelector<HTMLElement>(".info-campo-globo");
    const el = cuerpo.current;
    if (!info || !globo || !el) return;
    const ri = info.getBoundingClientRect();
    const area = scrollInterno ? el.getBoundingClientRect() : { top: 0, bottom: window.innerHeight };
    const abajo = area.bottom - ri.bottom;
    const arriba = ri.top - area.top;
    info.toggleAttribute("data-arriba", abajo < globo.offsetHeight + 16 && arriba > abajo);
  }, [scrollInterno]);

  // Sombra arriba / abajo del área de campos cuando queda contenido por desplazar. Atributos en el DOM: sin re-render.
  // Una lectura por cuadro (requestAnimationFrame): el scroll dispara muchos eventos seguidos.
  const cuadroSombras = useRef(0);
  const actualizarSombras = useCallback(() => {
    if (cuadroSombras.current) return;
    cuadroSombras.current = requestAnimationFrame(() => {
      cuadroSombras.current = 0;
      const el = cuerpo.current;
      const marco = el?.parentElement;
      if (!el || !marco) return;
      marco.toggleAttribute("data-mas-arriba", el.scrollTop > 2);
      marco.toggleAttribute("data-mas-abajo", el.scrollTop + el.clientHeight < el.scrollHeight - 2);
    });
  }, []);
  useEffect(() => {
    const el = cuerpo.current;
    if (!el) return;
    actualizarSombras();
    // El contenido cambia de alto al teclear (textarea), al mostrar u ocultar campos condicionales o al cambiar de ancho.
    const ro = new ResizeObserver(actualizarSombras);
    ro.observe(el);
    for (const hijo of Array.from(el.children)) ro.observe(hijo);
    return () => {
      ro.disconnect();
      cancelAnimationFrame(cuadroSombras.current);
      cuadroSombras.current = 0;
    };
  }, [actualizarSombras, paso]);

  // Muestra un error de guardado o transición: errores por campo, aviso general y salto al primer paso con error.
  function mostrarError(r: Extract<ResultadoAccion, { ok: false }>) {
    subirA.current = null; // el foco va al campo con error, no al título del paso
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
    // Misma limpieza que el servidor: con "No" no se valida ni se envía un valor oculto (p. ej. de un RAT antiguo).
    const leidos = construir(valores);
    const datos = { ...leidos, ...limpiezaCondicional(leidos) };
    setErrores({});
    setAviso({ tipo: "", texto: "" });
    // Misma validación que el servidor (validation.ts), antes de enviar: los errores aparecen sin ida y vuelta.
    // El servidor vuelve a validar igual (y además revisa catálogos y base de licitud).
    const previos = validarRat(datos, destino, contexto);
    if (Object.keys(previos).length) {
      mostrarError({ ok: false, error: "Datos no válidos", errores: previos });
      return;
    }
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
            evidencias,
          }
        : null,
    [rat, evidencias],
  );

  return (
    <form ref={formulario} onSubmit={guardar}>
      {rat && (
        <div className="barra-estado">
          <EstadoRatBadge estado={rat.estado_registro} />
          {/* HU-20: vencimiento derivado de la última revisión (+12 meses). Solo etiqueta: no cambia el estado. */}
          <span className="barra-estado-vencimiento">
            <VencimientoRatBadge aviso={rat.vencimiento} />
            <small className="muted numero">{rat.vencimiento.fechaTexto ? detalleVencimiento(rat.vencimiento, rat.vencimiento.fechaTexto) : "Sin fecha de revisión"}</small>
          </span>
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

      <nav ref={navPasos} className="pasos" aria-label="Pasos del registro">
        {lista.map((p, i) => {
          const a = avances[i];
          return (
            <button
              key={p.titulo}
              type="button"
              className={`paso ${i === paso ? "paso-activo" : ""} ${i < paso ? "paso-hecho" : ""} ${pasoConError(i) ? "paso-error" : ""} ${a.completo ? "paso-completo" : ""}`}
              aria-current={i === paso ? "step" : undefined}
              onClick={() => irAPaso(i)}
            >
              <span className="paso-num">
                {i + 1}
                {a.completo && <Icono nombre="check" className="icono paso-check" />}
              </span>{" "}
              <span>{p.titulo}</span>
              <span className="sr-only">{a.completo ? ", sección completa" : `, ${a.requeridosCompletos} de ${a.requeridos} obligatorios`}</span>
              {/* Avance del paso: línea fina al pie del botón, verde en proporción a los obligatorios completos. */}
              <span className="paso-linea" aria-hidden="true">
                <span style={{ width: `${a.pct}%` }} />
              </span>
            </button>
          );
        })}
      </nav>

      <fieldset disabled={bloqueado || enviando}>
        <section className="tarjeta tarjeta-paso">
          <div className="cabecera-paso">
            <span className="paso-contador">Paso {paso + 1} de {lista.length}</span>
            <div>
              <h2 id="titulo-paso" ref={tituloPaso} tabIndex={-1}>{actual.titulo}</h2>
              <p className="muted">{actual.intro}</p>
            </div>
          </div>
          {/* Área de campos con scroll propio en pantallas anchas: los botones de sección y la navegación quedan a la vista. */}
          <div className="paso-marco">
            {/* Región enfocable: con scroll interno se desplaza también con el teclado (flechas, Re Pág / Av Pág). */}
            <div
              ref={cuerpo}
              className="paso-cuerpo"
              onScroll={actualizarSombras}
              onPointerOver={orientarAyuda}
              onFocus={orientarAyuda}
              tabIndex={scrollInterno ? 0 : undefined /* sin scroll interno sería una parada de tabulación inútil */}
              role="region"
              aria-labelledby="titulo-paso"
            >
              <div className="rejilla">
                {/* Con respuesta "No", sus campos dependientes no aplican: se ocultan (el servidor los limpia al guardar). */}
                {actual.campos.filter((c) => !campoOculto(c.name, valores)).map((c) => (
                  <CampoRat
                    key={c.name}
                    c={c}
                    valor={valores[c.name] ?? ""}
                    error={errores[c.name]}
                    disabled={bloqueado || enviando}
                    onChange={cambiarValor}
                    requeridoCondicional={c.name in reglas.requeridos}
                    nota={c.name === "referencia_eipd" && !errores.referencia_eipd ? notaEipd : undefined /* con error, el error ya dice los motivos */}
                    destino={destino}
                  />
                ))}
              </div>
              {actual.sugerencia && (
                <div className="bloque-licitud">
                  <h3><Icono nombre="balanza" /> Base de licitud</h3>
                  {panel ? <BaseLicitudPanel rat={panel} /> : <SugerenciaVivo candidatos={candidatosVivos} />}
                </div>
              )}
            </div>
          </div>
          <BarraPaso avance={avances[paso]} paso={paso} />
        </section>

        <div className="navegacion">
          <button type="button" className="btn" disabled={paso === 0} onClick={() => irAPaso(paso - 1)}><Icono nombre="izquierda" /> Anterior</button>
          <div className="derecha">
            <button className="btn"><Icono nombre="guardar" /> {rat ? "Guardar cambios" : "Crear tratamiento"}</button>
            {paso < lista.length - 1 ? (
              <button type="button" className="btn btn-primario" onClick={() => irAPaso(paso + 1)}>Siguiente <Icono nombre="derecha" /></button>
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
