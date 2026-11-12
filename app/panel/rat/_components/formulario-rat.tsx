"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import type { Catalogos } from "@/modules/rat/catalogos";
import type { obtenerRat } from "@/modules/rat/service";
import { REQUERIDOS_APROBADO, REQUERIDOS_BORRADOR, REQUERIDOS_EN_REVISION } from "@/modules/rat/requeridos";
import { BASE_INFO, sugerirBase, type Base } from "@/modules/rat/licitud-reglas";
import { BaseLicitudPanel, type PanelLicitud } from "./base-licitud-panel";

type Rat = NonNullable<Awaited<ReturnType<typeof obtenerRat>>>;
type Opcion = { value: string; label: string };
type Campo = { name: string; label: string; ayuda?: string; tipo?: "area" | "fecha" | "select"; opciones?: Opcion[]; entradaLicitud?: "K" | "R" | "S" };

// Campos que alimentan la sugerencia de base (logica-sugerencia-base-licitud.md §2).
const ENTRADAS_LICITUD: Record<string, "K" | "R" | "S"> = { finalidadId: "K", categoriaTitularId: "R", categoriaDatoMaxId: "S" };
const ETIQUETA_ENTRADA: Record<"K" | "R" | "S", string> = { K: "Entrada K · finalidad", R: "Entrada R · titulares", S: "Entrada S · dato más sensible" };
type Paso = { titulo: string; intro: string; campos: Campo[]; sugerencia?: boolean };

const enumOpts = (xs: string[]): Opcion[] => xs.map((x) => ({ value: x, label: x.replaceAll("_", " ") }));

// Cinco pasos en el orden de la hoja RAT. Cada campo tiene una ayuda corta en lenguaje simple.
function pasos(c: Catalogos): Paso[] {
  const sino = enumOpts(c.enums.siNoPendiente);
  const fk = (xs: { id: number; nombre: string }[]): Opcion[] => xs.map((x) => ({ value: String(x.id), label: x.nombre }));
  return [
    {
      titulo: "Actividad",
      intro: "Describe la actividad en lenguaje simple. Es lo primero que revisará quien valide el registro.",
      campos: [
        { name: "proceso", label: "Proceso", ayuda: "Ej.: Gestión comercial" },
        { name: "subproceso", label: "Subproceso", ayuda: "Opcional" },
        { name: "actividad", label: "Actividad de tratamiento", ayuda: "Ej.: Envío de estado de cuenta" },
        { name: "descripcion", label: "Descripción", tipo: "area", ayuda: "Qué se hace con los datos y para qué, en dos o tres líneas" },
        { name: "areaPropietaria", label: "Área propietaria", ayuda: "La unidad que decide cómo opera este proceso" },
        { name: "responsableFila", label: "Responsable de mantener esta fila", ayuda: "Cargo, no nombre de persona" },
        { name: "estadoActividad", label: "Estado de la actividad", tipo: "select", opciones: enumOpts(c.enums.estadoActividad) },
      ],
    },
    {
      titulo: "Finalidad y licitud",
      intro: "Los campos marcados en azul (K, R y S) determinan la base de licitud sugerida. Completa esos tres primero.",
      sugerencia: true,
      campos: [
        { name: "finalidadId", label: "Finalidad", tipo: "select", opciones: fk(c.finalidades), entradaLicitud: "K" },
        { name: "finalidadEspecifica", label: "Finalidad específica", tipo: "area", ayuda: "Para qué se usan exactamente los datos en esta actividad" },
        { name: "categoriaTitularId", label: "Categoría de titulares", tipo: "select", opciones: fk(c.categoriasTitular), entradaLicitud: "R" },
        { name: "categoriaDatoMaxId", label: "Categoría de dato más sensible", tipo: "select", opciones: fk(c.categoriasDato), ayuda: "Si tratas más de una, elige la más sensible", entradaLicitud: "S" },
        { name: "fundamentoLicitud", label: "Fundamento legal", tipo: "area", ayuda: "Norma con artículo o una explicación breve" },
        { name: "evidenciaLicitud", label: "Evidencia de la licitud", tipo: "area", ayuda: "Documento que lo respalda, con nombre y versión" },
        { name: "estadoInfoLicitud", label: "Estado de la información de licitud", tipo: "select", opciones: enumOpts(c.enums.estadoInfoLicitud) },
      ],
    },
    {
      titulo: "Datos y origen",
      intro: "Qué datos se usan, de dónde vienen y cómo se procesan.",
      campos: [
        { name: "categoriasDatosDetalle", label: "Todas las categorías de datos", tipo: "area", ayuda: "Separadas por coma. No escribas datos de personas" },
        { name: "origenDatos", label: "Origen de los datos", tipo: "select", opciones: enumOpts(c.enums.origenDatos) },
        { name: "mecanismoObtencion", label: "Cómo se obtienen", tipo: "area", ayuda: "Formulario, contrato, API, carga masiva…" },
        { name: "operaciones", label: "Operaciones realizadas", tipo: "area", ayuda: "Recolección, registro, consulta, comunicación…" },
        { name: "sistemas", label: "Sistemas, aplicaciones y soportes", tipo: "area", ayuda: "Nombre genérico, sin direcciones ni claves" },
        { name: "decisionesAutomatizadas", label: "¿Decisiones automatizadas o perfilamiento?", tipo: "select", opciones: sino },
        { name: "granEscala", label: "¿Tratamiento a gran escala?", tipo: "select", opciones: sino },
        { name: "usaIA", label: "¿Usa IA o tecnología nueva?", tipo: "select", opciones: sino },
      ],
    },
    {
      titulo: "Terceros y conservación",
      intro: "Quién más recibe o trata los datos, y cuánto tiempo se conservan.",
      campos: [
        { name: "intervienenTerceros", label: "¿Intervienen encargados o destinatarios?", tipo: "select", opciones: sino },
        { name: "encargadosDetalle", label: "Encargados y destinatarios", tipo: "area", ayuda: "Nombre del proveedor o destinatario y su función" },
        { name: "transferenciaInternacional", label: "¿Transferencia internacional?", tipo: "select", opciones: sino },
        { name: "paisesDestino", label: "País(es) de destino", tipo: "area" },
        { name: "mecanismoTransferencia", label: "Mecanismo habilitante de la transferencia", tipo: "select", opciones: enumOpts(c.enums.mecanismoTransferencia) },
        { name: "plazoConservacionConfirmado", label: "Plazo de conservación", tipo: "area", ayuda: "Ej.: 5 años desde el término del contrato" },
        { name: "fundamentoPlazo", label: "Fundamento del plazo y forma de eliminación", tipo: "area" },
      ],
    },
    {
      titulo: "Seguridad, información y control",
      intro: "Cómo se protegen los datos, cómo se informa al titular y quién valida el registro.",
      campos: [
        { name: "medidasSeguridad", label: "Medidas de seguridad", tipo: "area", ayuda: "Descripción general, sin contraseñas ni direcciones IP" },
        { name: "evidenciaSeguridad", label: "Evidencia de seguridad", tipo: "area", ayuda: "Política o procedimiento, con versión" },
        { name: "medioInformacion", label: "Medio de información al titular", tipo: "select", opciones: enumOpts(c.enums.medioInformacion) },
        { name: "referenciaAviso", label: "Aviso o política (versión y URL)" },
        { name: "canalDerechos", label: "Canal para ejercer derechos", ayuda: "Correo o formulario que se monitorea" },
        { name: "referenciaEipd", label: "Referencia de la EIPD o justificación", tipo: "area" },
        { name: "fechaUltimaRevision", label: "Fecha de última revisión", tipo: "fecha" },
        { name: "validadoPorCargo", label: "Validado por (cargo)", ayuda: "Cargo de quien revisa, por ejemplo Oficial de Cumplimiento" },
        { name: "observaciones", label: "Observaciones", tipo: "area", ayuda: "De dónde salió la información, si hubo entrevistas, etc." },
      ],
    },
  ];
}

// Marca de obligatoriedad según el estado al que se quiere llegar (validation.ts).
function marca(name: string): string | null {
  if ((REQUERIDOS_BORRADOR as readonly string[]).includes(name)) return "obligatorio";
  if ((REQUERIDOS_EN_REVISION as readonly string[]).includes(name)) return "para enviar a revisión";
  if ((REQUERIDOS_APROBADO as readonly string[]).includes(name)) return "para aprobar";
  return null;
}

const ESTADO_BADGE: Record<string, string> = {
  BORRADOR: "badge",
  EN_REVISION: "badge badge-info",
  APROBADO: "badge badge-exito",
  DESACTIVADO: "badge",
};

// v: variante visual del botón (primario avanza, secundario devuelve, peligro desactiva).
const TRANSICIONES: Record<string, { a: string; texto: string; v: string }[]> = {
  BORRADOR: [{ a: "EN_REVISION", texto: "Enviar a revisión", v: "btn-primario" }],
  EN_REVISION: [{ a: "APROBADO", texto: "Aprobar", v: "btn-primario" }, { a: "BORRADOR", texto: "Devolver a borrador", v: "" }],
  APROBADO: [{ a: "DESACTIVADO", texto: "Desactivar", v: "btn-peligro" }],
  DESACTIVADO: [],
};

// Texto plano; fechas como YYYY-MM-DD para <input type="date">.
function valorInicial(rat: Rat | undefined, name: string): string {
  const v = rat?.[name as keyof Rat];
  if (v == null) return "";
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  return String(v);
}

// Vacío → null (el dominio marca los obligatorios); ids de FK → número (SPEC §5).
function construir(valores: Record<string, string>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(valores)) {
    const t = v.trim();
    out[k] = t === "" ? null : k.endsWith("Id") ? Number(t) : t;
  }
  return out;
}

function Campo({ c, valor, error, onChange, disabled }: { c: Campo; valor: string; error?: string; onChange: (v: string) => void; disabled: boolean }) {
  const id = `f-${c.name}`;
  const m = marca(c.name);
  const control =
    c.tipo === "area" ? (
      <textarea id={id} name={c.name} rows={3} value={valor} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    ) : c.tipo === "select" ? (
      <select id={id} name={c.name} value={valor} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
        <option value="">— elegir —</option>
        {c.opciones?.map((o) => (
          <option key={o.value} value={o.value}>{o.label}</option>
        ))}
      </select>
    ) : (
      <input id={id} name={c.name} type={c.tipo === "fecha" ? "date" : "text"} value={valor} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
    );
  const entrada = c.entradaLicitud;
  return (
    <div className={`${c.tipo === "area" ? "campo campo-ancho" : "campo"}${entrada ? " campo-licitud" : ""}`}>
      {entrada && <span className="etiqueta-entrada">{ETIQUETA_ENTRADA[entrada]}</span>}
      <label htmlFor={id}>
        {c.label}
        {m && <span className="marca-requerido"> · {m}</span>}
      </label>
      {c.ayuda && <span className="ayuda">{c.ayuda}</span>}
      {control}
      {error && <span className="error-campo" role="alert">{error}</span>}
    </div>
  );
}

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

export function FormularioRat({ catalogos, rat }: { catalogos: Catalogos; rat?: Rat }) {
  const router = useRouter();
  const lista = pasos(catalogos);
  const campos = lista.flatMap((p) => p.campos);
  // Estado local: tras un error los valores ingresados se conservan.
  const [valores, setValores] = useState<Record<string, string>>(() =>
    Object.fromEntries(campos.map((c) => [c.name, valorInicial(rat, c.name)])),
  );
  const [paso, setPaso] = useState(0);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState("");
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const bloqueado = rat?.estadoRegistro === "DESACTIVADO";

  // Sugerencia en vivo (solo para RAT nuevo): se recalcula con lo que el usuario va eligiendo.
  const candidatosVivos = useMemo<Base[]>(() => {
    const f = catalogos.finalidades.find((x) => String(x.id) === valores.finalidadId);
    const t = catalogos.categoriasTitular.find((x) => String(x.id) === valores.categoriaTitularId);
    const d = catalogos.categoriasDato.find((x) => String(x.id) === valores.categoriaDatoMaxId);
    if (!t || !d) return [];
    return sugerirBase({
      finalidad: f ? { nombre: f.nombre, admiteExcepcionSensible: f.admiteExcepcionSensible, bases: f.bases } : null,
      titular: { vulnerable: t.vulnerable },
      categoriaDato: { tipo: d.tipo },
    });
  }, [catalogos, valores.finalidadId, valores.categoriaTitularId, valores.categoriaDatoMaxId]);

  const pasoConError = (i: number) => lista[i].campos.some((c) => errores[c.name]);

  // Guardar y transiciones comparten manejo: error → errores por campo; ok → devuelve el JSON.
  async function enviar(url: string, method: string, body: unknown) {
    setEnviando(true);
    setErrores({});
    setAviso("");
    const r = await fetch(url, { method, headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    setEnviando(false);
    const data = await r.json();
    if (!r.ok) {
      setErrores(data.errors ?? {});
      setAviso(data.errors ? "Revisa los campos marcados" : data.error);
      if (data.errors) {
        // Lleva al primer paso que tenga un error.
        const primero = lista.findIndex((p) => p.campos.some((c) => data.errors[c.name]));
        if (primero >= 0) setPaso(primero);
      }
      return null;
    }
    return data;
  }

  async function guardar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const datos = construir(valores);
    if (!rat) {
      const nuevo = await enviar("/api/v1/rat", "POST", datos);
      if (nuevo) router.push(`/panel/rat/${nuevo.id}`);
      return;
    }
    if (await enviar(`/api/v1/rat/${rat.id}`, "PUT", datos)) {
      setAviso("Cambios guardados");
      router.refresh();
    }
  }

  async function transicionar(a: string) {
    if (!rat) return;
    if (await enviar(`/api/v1/rat/${rat.id}/estado`, "PATCH", { a, motivo })) {
      setMotivo("");
      setAviso("Estado actualizado");
      router.refresh();
    }
  }

  const actual = lista[paso];
  const panel: PanelLicitud | null = rat
    ? {
        ratId: rat.id,
        estadoRegistro: rat.estadoRegistro,
        estadoBaseLicitud: rat.estadoBaseLicitud,
        baseLicitudConfirmada: rat.baseLicitudConfirmada,
        baseRevisadaPor: rat.baseRevisadaPor,
        baseRevisadaAt: rat.baseRevisadaAt ? new Date(rat.baseRevisadaAt).toISOString() : null,
        candidatos: rat.sugerenciaBase.candidatos,
        cambio: rat.sugerenciaBase.cambio,
        licitud: (rat.licitud as Record<string, unknown> | null) ?? null,
      }
    : null;

  return (
    <form onSubmit={guardar}>
      {rat && (
        <div className="barra-estado">
          <span className={ESTADO_BADGE[rat.estadoRegistro] ?? "badge"}>{rat.estadoRegistro.replaceAll("_", " ")}</span>
          <span className="badge">Revisión: {rat.estadoRevision}</span>
          <span className="badge">Completitud: {rat.completitud}%</span>
          <span className="badge">Base: {rat.estadoBaseLicitud === "REVISADO" ? "confirmada" : "sugerida"}</span>
        </div>
      )}
      {aviso && <p className="aviso" role="alert">{aviso}</p>}

      <nav className="pasos" aria-label="Pasos del registro">
        {lista.map((p, i) => (
          <button
            key={p.titulo}
            type="button"
            className={`paso ${i === paso ? "paso-activo" : ""} ${pasoConError(i) ? "paso-error" : ""}`}
            aria-current={i === paso ? "step" : undefined}
            onClick={() => setPaso(i)}
          >
            <span className="paso-num">{i + 1}</span> {p.titulo}
          </button>
        ))}
      </nav>

      <fieldset disabled={bloqueado || enviando}>
        <section className="tarjeta">
          <h2>{paso + 1} · {actual.titulo}</h2>
          <p className="muted">{actual.intro}</p>
          <div className="rejilla">
            {actual.campos.map((c) => (
              <Campo
                key={c.name}
                c={c}
                valor={valores[c.name] ?? ""}
                error={errores[c.name]}
                disabled={bloqueado || enviando}
                onChange={(v) => setValores((prev) => ({ ...prev, [c.name]: v }))}
              />
            ))}
          </div>
          {actual.sugerencia && (
            <div className="bloque-licitud">
              <h3>Base de licitud</h3>
              {panel ? <BaseLicitudPanel rat={panel} /> : <SugerenciaVivo candidatos={candidatosVivos} />}
            </div>
          )}
        </section>

        <div className="navegacion">
          <button type="button" className="btn" disabled={paso === 0} onClick={() => setPaso((x) => x - 1)}>Anterior</button>
          {paso < lista.length - 1 ? (
            <button type="button" className="btn btn-primario" onClick={() => setPaso((x) => x + 1)}>Siguiente</button>
          ) : null}
          <button className="btn">{rat ? "Guardar cambios" : "Crear tratamiento"}</button>
        </div>
      </fieldset>

      {rat && (TRANSICIONES[rat.estadoRegistro]?.length ?? 0) > 0 && (
        <section className="tarjeta">
          <h2>Estado del registro</h2>
          <p className="muted">Para enviar a revisión o aprobar, completa los campos marcados y confirma la base de licitud.</p>
          <div className="campo campo-ancho">
            <label htmlFor="f-motivo">Motivo (obligatorio para devolver o desactivar)</label>
            <textarea id="f-motivo" rows={2} value={motivo} onChange={(e) => setMotivo(e.target.value)} />
            {errores.motivo && <span className="error-campo" role="alert">{errores.motivo}</span>}
          </div>
          <div className="acciones">
            {TRANSICIONES[rat.estadoRegistro].map((t) => (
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
