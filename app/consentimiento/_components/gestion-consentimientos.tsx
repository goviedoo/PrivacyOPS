"use client";

import { useRef, useState, type FormEvent } from "react";
import { atributosCampo, CampoFormulario, useFocoErrores } from "../../panel/_components/campo";
import { enviarJson, erroresDe } from "../../panel/_components/api-cliente";
import { fechaCorta } from "../../panel/_components/fecha";
import pub from "../../ejercer-derechos/_components/publico.module.css";
import s from "./consentimiento.module.css";

type Estado = "PENDIENTE" | "OTORGADO" | "RECHAZADO" | "REVOCADO";
type Dato = { nombre: string; sensible: boolean; tipo: string };
type Solicitud = {
  id: string;
  tratamiento_id: string;
  actividad: string;
  estado: Estado;
  termino: string | null;
  version_termino: string | null;
  datos: Dato[];
  datos_detalle: string | null;
  fecha_solicitud: string;
  fecha_aceptado: string | null;
  fecha_rechazo: string | null;
  fecha_revocacion: string | null;
  motivo_revocacion: string | null;
};
type Resultado = { nombre: string; solicitudes: Solicitud[] };

const BADGE: Record<Estado, [string, string]> = {
  PENDIENTE: ["badge badge-advertencia", "Pendiente"],
  OTORGADO: ["badge badge-exito", "Otorgado"],
  RECHAZADO: ["badge", "Rechazado"],
  REVOCADO: ["badge badge-peligro", "Revocado"],
};

function ultimoMovimiento(c: Solicitud) {
  if (c.fecha_revocacion) return `Retirado el ${fechaCorta(c.fecha_revocacion)}`;
  if (c.fecha_rechazo) return `Rechazado el ${fechaCorta(c.fecha_rechazo)}`;
  if (c.fecha_aceptado) return `Otorgado el ${fechaCorta(c.fecha_aceptado)}`;
  return `Solicitado el ${fechaCorta(c.fecha_solicitud)}`;
}

// Datos personales que usará el tratamiento. Los sensibles (art. 16 de la Ley 21.719) van primero y destacados.
function DatosTratamiento({ datos, detalle }: { datos: Dato[]; detalle: string | null }) {
  if (!datos.length && !detalle) return null;
  const orden = [...datos].sort((a, b) => Number(b.sensible) - Number(a.sensible));
  const haySensibles = orden.some((d) => d.sensible);
  return (
    <div className={s.datos}>
      <h4>Datos que se usarán</h4>
      <ul className={s.lista}>
        {orden.map((d) => (
          <li key={d.nombre} className={d.sensible ? `${s.dato} ${s.sensible}` : s.dato}>
            {d.nombre}
            {d.sensible && <span>· sensible</span>}
          </li>
        ))}
      </ul>
      {detalle && <p className={s.detalle}>{detalle}</p>}
      {haySensibles && <p className={s.avisoSensible}>Incluye datos sensibles: requieren tu consentimiento expreso y puedes retirarlo cuando quieras.</p>}
    </div>
  );
}

// Página pública: el titular se identifica con RUT + correo, ve sus solicitudes y acepta, rechaza o retira.
// La identidad se reenvía en cada acción (no hay sesión del titular).
export function GestionConsentimientos() {
  const [identidad, setIdentidad] = useState({ rut: "", correo: "" });
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<string | null>(null);
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [confirmando, setConfirmando] = useState<{ id: string; tipo: "RECHAZAR" | "REVOCAR" } | null>(null);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [anuncio, setAnuncio] = useState("");
  const formulario = useFocoErrores<HTMLFormElement>(errores);
  const saludo = useRef<HTMLHeadingElement>(null);

  async function consultar(silencioso = false) {
    const r = await enviarJson("/api/v1/consentimientos/busqueda", "POST", identidad);
    const data = erroresDe(r.data);
    if (!r.ok) {
      setErrores(data.errors ?? {});
      setAviso(data.errors ? null : data.error ?? "No pudimos consultar tus solicitudes. Inténtalo de nuevo.");
      setResultado(null);
      return false;
    }
    setResultado(r.data as Resultado);
    if (!silencioso) requestAnimationFrame(() => saludo.current?.focus());
    return true;
  }

  async function enviarIdentidad(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErrores({});
    setAviso(null);
    try {
      await consultar();
    } finally {
      setEnviando(false);
    }
  }

  async function actuar(id: string, ruta: "respuesta" | "revocacion", cuerpo: Record<string, unknown>, mensaje: string) {
    setEnviando(true);
    setAviso(null);
    try {
      const r = await enviarJson(`/api/v1/consentimientos/${id}/${ruta}`, "POST", { ...identidad, ...cuerpo });
      if (!r.ok) {
        const data = erroresDe(r.data);
        setAviso(Object.values(data.errors ?? {})[0] ?? data.error ?? "No pudimos registrar tu respuesta. Inténtalo de nuevo.");
        return;
      }
      setConfirmando(null);
      setMotivo("");
      setAnuncio(mensaje);
      await consultar(true);
    } finally {
      setEnviando(false);
    }
  }

  function salir() {
    setResultado(null);
    setIdentidad({ rut: "", correo: "" });
    setConfirmando(null);
    setAviso(null);
  }

  if (!resultado) {
    return (
      <>
        <div className={pub.intro}>
          <h1>Gestiona tus consentimientos</h1>
          <p>Revisa qué tratamientos de tus datos te han pedido autorizar, acepta o rechaza cada uno, y retira cuando quieras un consentimiento que ya diste.</p>
        </div>
        <form className={`tarjeta ${pub.tarjeta}`} ref={formulario} onSubmit={enviarIdentidad} noValidate>
          {aviso && <p className="aviso aviso-alerta" role="alert">{aviso}</p>}
          <CampoFormulario id="cons-rut" etiqueta="RUT" requerido marca={null} ayuda="Con o sin puntos, con guion y dígito verificador." error={errores.rut}>
            <input id="cons-rut" value={identidad.rut} autoComplete="off" placeholder="12.345.678-5" disabled={enviando}
              onChange={(e) => setIdentidad((v) => ({ ...v, rut: e.target.value }))} {...atributosCampo("cons-rut", "Con o sin puntos, con guion y dígito verificador.", errores.rut)} />
          </CampoFormulario>
          <CampoFormulario id="cons-correo" etiqueta="Correo electrónico" requerido marca={null} ayuda="El mismo correo con el que te registraron." error={errores.correo}>
            <input id="cons-correo" type="email" value={identidad.correo} autoComplete="email" disabled={enviando}
              onChange={(e) => setIdentidad((v) => ({ ...v, correo: e.target.value }))} {...atributosCampo("cons-correo", "El mismo correo con el que te registraron.", errores.correo)} />
          </CampoFormulario>
          <button className="btn btn-primario btn-bloque" type="submit" disabled={enviando}>{enviando ? "Consultando…" : "Ver mis solicitudes"}</button>
        </form>
      </>
    );
  }

  const activas = resultado.solicitudes.filter((c) => c.estado === "PENDIENTE" || c.estado === "OTORGADO");
  const cerradas = resultado.solicitudes.filter((c) => c.estado === "RECHAZADO" || c.estado === "REVOCADO");
  const pendientes = activas.filter((c) => c.estado === "PENDIENTE").length;

  const tarjeta = (c: Solicitud, conAcciones: boolean) => {
    const enConfirmacion = conAcciones && confirmando?.id === c.id;
    const revocar = confirmando?.tipo === "REVOCAR";
    return (
      <article key={c.id} className={s.solicitud} aria-labelledby={`h-${c.id}`}>
        <div className={s.cabecera}>
          <div>
            <h3 id={`h-${c.id}`} tabIndex={-1}>{c.actividad}</h3>
            <div className={s.meta}>{c.tratamiento_id} · {ultimoMovimiento(c)}</div>
          </div>
          <span className={BADGE[c.estado][0]}>{BADGE[c.estado][1]}</span>
        </div>
        {conAcciones && <DatosTratamiento datos={c.datos} detalle={c.datos_detalle} />}
        {conAcciones && c.termino && (
          <blockquote className={s.termino}>
            {c.termino}
            {c.version_termino && <small>Término {c.version_termino}</small>}
          </blockquote>
        )}
        {!conAcciones && c.motivo_revocacion && <p className="muted">Motivo: «{c.motivo_revocacion}»</p>}
        {enConfirmacion ? (
          <div className={s.confirmar} role="group" aria-labelledby={`cf-${c.id}`}>
            <p id={`cf-${c.id}`}>
              <strong>{revocar ? "¿Retirar tu consentimiento?" : "¿Rechazar esta solicitud?"}</strong>{" "}
              {revocar ? "Dejarán de usar tus datos para este fin. No se puede deshacer." : "No se usarán tus datos para este fin. No se puede deshacer."}
            </p>
            {revocar && (
              <div className="campo">
                <label htmlFor={`m-${c.id}`}>Motivo <span className="marca-requerido">opcional</span></label>
                <textarea id={`m-${c.id}`} maxLength={500} value={motivo} disabled={enviando} onChange={(e) => setMotivo(e.target.value)} />
              </div>
            )}
            <div className="acciones">
              <button type="button" className="btn btn-peligro" disabled={enviando}
                onClick={() => (revocar
                  ? actuar(c.id, "revocacion", { motivo }, "Consentimiento retirado.")
                  : actuar(c.id, "respuesta", { decision: "RECHAZAR" }, "Solicitud rechazada."))}>
                {revocar ? "Retirar consentimiento" : "Rechazar"}
              </button>
              <button type="button" className="btn" disabled={enviando} onClick={() => setConfirmando(null)}>Volver</button>
            </div>
          </div>
        ) : conAcciones && c.estado === "PENDIENTE" ? (
          <div className="acciones">
            <button type="button" className="btn btn-primario" disabled={enviando} onClick={() => actuar(c.id, "respuesta", { decision: "ACEPTAR" }, "Consentimiento otorgado.")}>Acepto</button>
            <button type="button" className="btn" disabled={enviando} onClick={() => setConfirmando({ id: c.id, tipo: "RECHAZAR" })}>No acepto</button>
          </div>
        ) : conAcciones && c.estado === "OTORGADO" ? (
          <div className="acciones">
            <button type="button" className="btn btn-peligro" disabled={enviando} onClick={() => { setMotivo(""); setConfirmando({ id: c.id, tipo: "REVOCAR" }); }}>Retirar consentimiento</button>
          </div>
        ) : null}
      </article>
    );
  };

  return (
    <>
      <div className={s.identidad}>
        <div>
          <h1 ref={saludo} tabIndex={-1}>Hola, {resultado.nombre}</h1>
          <p className="muted">{pendientes ? `Tienes ${pendientes} ${pendientes === 1 ? "solicitud pendiente" : "solicitudes pendientes"} de respuesta.` : "No tienes solicitudes pendientes."}</p>
        </div>
        <button type="button" className="btn" onClick={salir}>Salir</button>
      </div>
      <p className="sr-only" aria-live="polite">{anuncio}</p>
      {aviso && <p className="aviso aviso-error" role="alert">{aviso}</p>}
      <div className={`tarjeta ${pub.tarjeta}`}>
        {activas.length ? activas.map((c) => tarjeta(c, true)) : <p className="muted">No tienes consentimientos vigentes ni pendientes.</p>}
      </div>
      {cerradas.length > 0 && (
        <section className={s.historial} aria-labelledby="titulo-historial">
          <h2 id="titulo-historial">Historial</h2>
          <div className={`tarjeta ${pub.tarjeta}`}>{cerradas.map((c) => tarjeta(c, false))}</div>
        </section>
      )}
    </>
  );
}
