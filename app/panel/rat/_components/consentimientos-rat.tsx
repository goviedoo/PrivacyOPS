"use client";

import { useRouter } from "next/navigation";
import { Fragment, useState, type FormEvent } from "react";
import { atributosCampo, CampoFormulario, useFocoErrores } from "../../_components/campo";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { fechaCorta } from "../../_components/fecha";
import s from "./consentimientos.module.css";

export type EstadoConsentimiento = "PENDIENTE" | "OTORGADO" | "RECHAZADO" | "REVOCADO";

export type ConsentimientoCliente = {
  id: string;
  estado: EstadoConsentimiento;
  rut: string;
  nombre: string;
  correo: string;
  fechaSolicitud: string;
  fechaAceptado: string | null;
  fechaRechazo: string | null;
  fechaRevocacion: string | null;
  motivoRevocacion: string | null;
  versionTermino: string | null;
};

const ESTADOS: { clave: EstadoConsentimiento; plural: string; texto: string; clase: string }[] = [
  { clave: "PENDIENTE", plural: "Pendientes", texto: "Pendiente", clase: "badge badge-advertencia" },
  { clave: "OTORGADO", plural: "Otorgados", texto: "Otorgado", clase: "badge badge-exito" },
  { clave: "RECHAZADO", plural: "Rechazados", texto: "Rechazado", clase: "badge" },
  { clave: "REVOCADO", plural: "Revocados", texto: "Revocado", clase: "badge badge-peligro" },
];
const INFO = Object.fromEntries(ESTADOS.map((e) => [e.clave, e])) as Record<EstadoConsentimiento, (typeof ESTADOS)[number]>;
const VACIO = { rut: "", nombre_completo: "", correo_titular: "" };

// Nombre de pila + inicial del apellido: la lista no repite el nombre completo (está en el detalle).
const nombreCorto = (n: string) => {
  const [a, b] = n.split(" ");
  return b ? `${a} ${b[0]}.` : a;
};
// RUT canónico 12345678-5 → 12.345.678-5.
const rutConPuntos = (r: string) => r.replace(/^(\d+)-/, (_, c: string) => `${c.replace(/\B(?=(\d{3})+(?!\d))/g, ".")}-`);

function eventos(c: ConsentimientoCliente): [string, string][] {
  const lista: [string, string][] = [[c.fechaSolicitud, "Invitación creada"]];
  if (c.fechaAceptado) lista.push([c.fechaAceptado, "Otorgado por el titular · web"]);
  if (c.fechaRechazo) lista.push([c.fechaRechazo, "Rechazado por el titular · web"]);
  if (c.fechaRevocacion) lista.push([c.fechaRevocacion, "Revocado por el titular · web"]);
  return lista;
}

// Consentimientos de los titulares para un RAT con base de consentimiento: invitar y seguir sus respuestas.
// `habilitado` = la base actual es el consentimiento y el RAT no está dado de baja; si no, solo lectura.
// `terminoActual`: id de la evidencia del término que se generaría hoy; las pendientes con otra versión se avisan.
export function ConsentimientosRat({ ratId, consentimientos, habilitado, terminoActual }: {
  ratId: string; consentimientos: ConsentimientoCliente[]; habilitado: boolean; terminoActual: string | null;
}) {
  const router = useRouter();
  const [filtro, setFiltro] = useState<EstadoConsentimiento | "TODOS">("TODOS");
  const [abiertos, setAbiertos] = useState<Set<string>>(new Set());
  const [invitando, setInvitando] = useState(false);
  const [nuevo, setNuevo] = useState(VACIO);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [aviso, setAviso] = useState<{ tipo: "ok" | "error"; texto: string } | null>(null);
  const [enviando, setEnviando] = useState(false);
  const formulario = useFocoErrores<HTMLFormElement>(errores);

  const visibles = filtro === "TODOS" ? consentimientos : consentimientos.filter((c) => c.estado === filtro);
  const cuenta = (e: EstadoConsentimiento) => consentimientos.filter((c) => c.estado === e).length;
  // shortcut: el aviso solo informa; con una invitación PENDIENTE no se puede reinvitar ni anular, así que no hay forma
  // de enviarle al titular el término nuevo. Agregar "Anular invitación" (estado final auditado) si se necesita.
  const anterior = (c: ConsentimientoCliente) => terminoActual !== null && c.estado === "PENDIENTE" && c.versionTermino !== terminoActual;
  const pendientesAnteriores = consentimientos.filter(anterior).length;

  function alternar(id: string) {
    setAbiertos((a) => {
      const b = new Set(a);
      if (!b.delete(id)) b.add(id);
      return b;
    });
  }

  async function invitar(e: FormEvent) {
    e.preventDefault();
    setEnviando(true);
    setErrores({});
    setAviso(null);
    try {
      const r = await enviarJson(`/api/v1/rat/${ratId}/consentimientos`, "POST", nuevo);
      if (!r.ok) {
        const data = erroresDe(r.data);
        setErrores(data.errors ?? {});
        if (!data.errors) setAviso({ tipo: "error", texto: data.error ?? "No se pudo crear la invitación" });
        return;
      }
      setAviso({ tipo: "ok", texto: `Invitación creada para ${nombreCorto(nuevo.nombre_completo.trim())}. Indícale que entre a /consentimiento con su RUT y correo.` });
      setNuevo(VACIO);
      setInvitando(false);
      setFiltro("TODOS");
      router.refresh();
    } finally {
      setEnviando(false);
    }
  }

  const campo = (id: keyof typeof VACIO, etiqueta: string, tipo = "text", placeholder?: string) => (
    <CampoFormulario id={`con-${id}`} etiqueta={etiqueta} requerido marca={null} error={errores[id]}>
      <input
        id={`con-${id}`}
        type={tipo}
        value={nuevo[id]}
        placeholder={placeholder}
        autoComplete="off"
        disabled={enviando}
        onChange={(ev) => setNuevo((n) => ({ ...n, [id]: ev.target.value }))}
        {...atributosCampo(`con-${id}`, undefined, errores[id])}
      />
    </CampoFormulario>
  );

  return (
    <section className="tarjeta tarjeta-tabla contenedor-tabla" aria-labelledby="titulo-consentimientos">
      <div className="cabecera-tarjeta">
        <div>
          <h2 id="titulo-consentimientos">Consentimientos de titulares</h2>
          <p className="muted">
            {habilitado
              ? "Cada titular acepta o rechaza el término desde la página pública de consentimientos."
              : "La base de licitud ya no es el consentimiento o el RAT está dado de baja: solo lectura."}
          </p>
        </div>
        {habilitado && (
          <button type="button" className="btn btn-primario" aria-expanded={invitando} aria-controls="form-invitar" onClick={() => { setInvitando((v) => !v); setErrores({}); }}>
            <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            Invitar titular
          </button>
        )}
      </div>

      {aviso && (
        <p className={aviso.tipo === "ok" ? "aviso aviso-ok" : "aviso aviso-error"} role={aviso.tipo === "ok" ? "status" : "alert"} style={{ margin: "0 1.5rem 1rem" }}>
          {aviso.texto}
        </p>
      )}

      {pendientesAnteriores > 0 && (
        <p className="aviso aviso-alerta" role="status" style={{ margin: "0 1.5rem 1rem" }}>
          {pendientesAnteriores === 1 ? "1 titular pendiente recibió" : `${pendientesAnteriores} titulares pendientes recibieron`} una versión anterior del
          término: el RAT cambió después de la invitación. Si acepta, queda registrado el texto que se le envió, no el actual.
        </p>
      )}

      {habilitado && invitando && (
        <form id="form-invitar" className={s.invitar} ref={formulario} onSubmit={invitar} noValidate>
          <h3>Nueva invitación</h3>
          <div className={s.rejilla}>
            {campo("rut", "RUT", "text", "12.345.678-5")}
            {campo("nombre_completo", "Nombre completo")}
            {campo("correo_titular", "Correo", "email")}
          </div>
          <p className="muted" style={{ marginTop: "0.875rem" }}>
            Sin envío de correo en esta fase: el titular entra a la página de consentimientos con su RUT y este correo.
          </p>
          <div className="acciones" style={{ marginTop: "0.875rem" }}>
            <button className="btn btn-primario" type="submit" disabled={enviando}>{enviando ? "Creando…" : "Crear invitación"}</button>
            <button className="btn" type="button" disabled={enviando} onClick={() => { setInvitando(false); setNuevo(VACIO); setErrores({}); }}>Cancelar</button>
          </div>
        </form>
      )}

      {consentimientos.length > 0 && (
        <div className={s.segmentos} role="group" aria-label="Filtrar por estado">
          <button type="button" className={s.segmento} aria-pressed={filtro === "TODOS"} onClick={() => setFiltro("TODOS")}>
            Todos <span className={s.n}>{consentimientos.length}</span>
          </button>
          {ESTADOS.map((e) => (
            <button key={e.clave} type="button" className={s.segmento} aria-pressed={filtro === e.clave} onClick={() => setFiltro(e.clave)}>
              {e.plural} <span className={s.n}>{cuenta(e.clave)}</span>
            </button>
          ))}
        </div>
      )}

      {visibles.length === 0 ? (
        <p className={s.vacio}>{consentimientos.length ? "No hay titulares en este estado." : "Aún no has invitado titulares a este tratamiento."}</p>
      ) : (
        <div className="tabla-scroll">
          <table className="tabla">
            <thead>
              <tr><th>Titular</th><th>RUT</th><th>Estado</th><th>Último movimiento</th><th><span className="sr-only">Detalle</span></th></tr>
            </thead>
            <tbody>
              {visibles.map((c) => {
                const abierto = abiertos.has(c.id);
                const lista = eventos(c);
                return (
                  <Fragment key={c.id}>
                    <tr>
                      <td className={s.titular}>{nombreCorto(c.nombre)}</td>
                      <td className={s.rut}>{rutConPuntos(c.rut)}</td>
                      <td><span className={INFO[c.estado].clase}>{INFO[c.estado].texto}</span>{anterior(c) && <small className="muted"> · versión anterior</small>}</td>
                      <td className="numero">{fechaCorta(lista[lista.length - 1][0])}</td>
                      <td className="chevron">
                        <button type="button" className={s.expandir} aria-expanded={abierto} aria-controls={`det-${c.id}`} aria-label={`Ver detalle de ${nombreCorto(c.nombre)}`} onClick={() => alternar(c.id)}>
                          <svg className="icono" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
                        </button>
                      </td>
                    </tr>
                    <tr className="fila-detalle" id={`det-${c.id}`} hidden={!abierto}>
                      <td colSpan={5}>
                        <div className={s.detalle}>
                          <dl>
                            <dt>Nombre</dt><dd>{c.nombre}</dd>
                            <dt>Correo</dt><dd>{c.correo}</dd>
                            <dt>Término</dt><dd>{c.versionTermino ?? "—"}{anterior(c) && " · versión anterior"}</dd>
                            {c.motivoRevocacion && <><dt>Motivo</dt><dd>«{c.motivoRevocacion}»</dd></>}
                          </dl>
                          <ol className={s.lineaTiempo}>
                            {lista.map(([f, t]) => <li key={t}><time dateTime={f}>{fechaCorta(f)}</time><span>{t}</span></li>)}
                          </ol>
                        </div>
                      </td>
                    </tr>
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
