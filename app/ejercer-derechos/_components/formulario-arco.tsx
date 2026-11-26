"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { SOLI_TIPO, type SoliTipo } from "@/modules/arco/dominios";
import { Icono } from "../../_components/iconos";
import { atributosCampo, CampoFormulario, idError, useFocoErrores } from "../../panel/_components/campo";
import { enviarJson } from "../../panel/_components/api-cliente";
import {
  aPayload,
  DESCRIPCION_MAX,
  envioPermitido,
  formatearFechaLimite,
  guardarEnvios,
  interpretarRespuesta,
  leerEnvios,
  MENSAJE_LIMITE_ENVIOS,
  registrarEnvio,
  validarFormulario,
  VALORES_INICIALES,
  type ValoresFormulario,
} from "../validacion-cliente";
import { DEMO, DEMO_ARCO } from "@/lib/demo";
import s from "./publico.module.css";

// Texto de cada tipo para quien no conoce el término legal. Tipado con SoliTipo: si cambia la lista, falla aquí.
const DESCRIPCION_TIPO: Record<SoliTipo, string> = {
  Acceso: "ver qué datos tienen sobre mí",
  Rectificación: "corregir mis datos",
  Supresión: "eliminar mis datos",
  Oposición: "oponerme a un tratamiento",
  Portabilidad: "llevar mis datos a otro lugar",
  Bloqueo: "suspender el tratamiento de mis datos",
};

const AYUDA_RUT = "Con o sin puntos, con guion y dígito verificador. Por ejemplo, 12.345.678-5.";
const AYUDA_NOMBRE = "Debe coincidir con el nombre que tenemos registrado.";
const AYUDA_CORREO = "Debe coincidir con el correo que tenemos registrado.";

// localStorage puede no existir o lanzar (modo privado): en ese caso el límite queda solo en memoria.
function almacenNavegador(): Pick<Storage, "getItem" | "setItem"> | undefined {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
}

type Confirmacion = { numeroCaso: string; fechaLimite: string };

// Formulario público ARCO+ (HU-06). Sin sesión. Las reglas de validación son las del servidor (validacion-cliente.ts).
export function FormularioArco() {
  const [valores, setValores] = useState<ValoresFormulario>(DEMO ? { ...VALORES_INICIALES, ...DEMO_ARCO, soli_tipo: DEMO_ARCO.soli_tipo as SoliTipo } : VALORES_INICIALES);
  const [errores, setErrores] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [marcas, setMarcas] = useState<number[]>([]);
  const [confirmacion, setConfirmacion] = useState<Confirmacion | null>(null);
  // Guarda síncrona contra doble clic: el estado de React llega tarde para la segunda pulsación.
  const enviandoRef = useRef(false);
  const formRef = useFocoErrores<HTMLFormElement>(errores);
  const tituloRef = useRef<HTMLHeadingElement>(null);

  // Tras montar (no existe en el servidor): carga el historial de envíos de este navegador.
  useEffect(() => {
    setMarcas(leerEnvios(almacenNavegador()));
  }, []);

  // Al confirmar, el foco va al título para que un lector de pantalla anuncie el resultado.
  useEffect(() => {
    if (confirmacion) tituloRef.current?.focus();
  }, [confirmacion]);

  const limiteAlcanzado = !envioPermitido(marcas, Date.now());
  const ayudaDescripcion = `Máximo ${DESCRIPCION_MAX} caracteres. Describe qué necesitas (${valores.descripcion.trim().length}/${DESCRIPCION_MAX}).`;

  function actualizar<K extends keyof ValoresFormulario>(campo: K, valor: ValoresFormulario[K]) {
    setValores((v) => ({ ...v, [campo]: valor }));
  }

  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (enviandoRef.current) return;
    setGeneral("");

    const nuevosErrores = validarFormulario(valores);
    setErrores(nuevosErrores);
    if (Object.keys(nuevosErrores).length > 0) return;

    const ahora = Date.now();
    if (!envioPermitido(marcas, ahora)) {
      setGeneral(MENSAJE_LIMITE_ENVIOS);
      return;
    }
    // Cuenta cada petición que sale hacia el API, incluidas las que luego fallan por NO_VERIFICADO.
    const conMarca = registrarEnvio(marcas, ahora);
    setMarcas(conMarca);
    guardarEnvios(almacenNavegador(), conMarca);

    enviandoRef.current = true;
    setEnviando(true);
    try {
      const r = await enviarJson("/api/v1/arco", "POST", aPayload(valores));
      const resultado = interpretarRespuesta(r.status, r.data);
      if (resultado.tipo === "creada") setConfirmacion({ numeroCaso: resultado.numeroCaso, fechaLimite: resultado.fechaLimite });
      else if (resultado.tipo === "campos") setErrores(resultado.errores);
      else setGeneral(resultado.mensaje);
    } finally {
      enviandoRef.current = false;
      setEnviando(false);
    }
  }

  function nuevaSolicitud() {
    setValores(VALORES_INICIALES);
    setErrores({});
    setGeneral("");
    setConfirmacion(null);
  }

  if (confirmacion) {
    const fechaTexto = confirmacion.fechaLimite ? formatearFechaLimite(confirmacion.fechaLimite) : null;
    return (
      <section className={`tarjeta ${s.tarjeta}`} aria-labelledby="titulo-confirmacion">
        <div className={s.confirmacion}>
          <span className={s.iconoExito} aria-hidden="true">
            <Icono nombre="check" />
          </span>
          <h1 id="titulo-confirmacion" ref={tituloRef} tabIndex={-1} className={s.enfoque}>
            Recibimos tu solicitud
          </h1>
          <p className={s.resumen}>Tu número de caso es:</p>
          <p className={s.numeroCaso}>{confirmacion.numeroCaso}</p>
          <p className={`muted ${s.resumen}`}>Guárdalo: es tu única constancia de la solicitud.</p>
          <p className={s.resumen}>
            Esta plataforma no tiene consulta de estado en línea. No podrás revisar el avance de tu solicitud desde aquí.
          </p>
          {fechaTexto && (
            <p className={s.resumen}>
              Plazo máximo de respuesta: <strong>{fechaTexto}</strong>.
            </p>
          )}
          <div className="acciones">
            <button type="button" className="btn" onClick={nuevaSolicitud}>Enviar otra solicitud</button>
          </div>
        </div>
      </section>
    );
  }

  return (
    <>
      <div className={s.intro}>
        <h1>Ejerce tus derechos sobre tus datos personales</h1>
        <p>Completa el formulario para enviar una solicitud ARCO+. No necesitas crear una cuenta ni iniciar sesión.</p>
      </div>

      <section className={`tarjeta ${s.tarjeta}`} aria-label="Formulario de solicitud ARCO+">
        <p className="muted">Todos los campos son obligatorios.</p>
        {/* method="post": si el JavaScript no carga, los datos del titular no deben viajar en la URL (GET). */}
        <form ref={formRef} method="post" onSubmit={enviar} noValidate aria-busy={enviando}>
          <CampoFormulario id="soli_tipo" etiqueta="Tipo de solicitud" requerido error={errores.soli_tipo}>
            <select
              id="soli_tipo"
              name="soli_tipo"
              value={valores.soli_tipo}
              onChange={(e) => actualizar("soli_tipo", e.target.value)}
              {...atributosCampo("soli_tipo", undefined, errores.soli_tipo)}
            >
              <option value="">Selecciona una opción</option>
              {SOLI_TIPO.map((t) => (
                <option key={t} value={t}>
                  {`${t}: ${DESCRIPCION_TIPO[t]}`}
                </option>
              ))}
            </select>
          </CampoFormulario>

          <CampoFormulario id="rut" etiqueta="RUT" requerido ayuda={AYUDA_RUT} error={errores.rut}>
            <input
              id="rut"
              name="rut"
              type="text"
              inputMode="text"
              autoComplete="off"
              spellCheck={false}
              placeholder="12.345.678-5"
              value={valores.rut}
              onChange={(e) => actualizar("rut", e.target.value)}
              {...atributosCampo("rut", AYUDA_RUT, errores.rut)}
            />
          </CampoFormulario>

          <CampoFormulario id="nombre_completo" etiqueta="Nombre completo" requerido ayuda={AYUDA_NOMBRE} error={errores.nombre_completo}>
            <input
              id="nombre_completo"
              name="nombre_completo"
              type="text"
              autoComplete="name"
              value={valores.nombre_completo}
              onChange={(e) => actualizar("nombre_completo", e.target.value)}
              {...atributosCampo("nombre_completo", AYUDA_NOMBRE, errores.nombre_completo)}
            />
          </CampoFormulario>

          <CampoFormulario id="correo_titular" etiqueta="Correo electrónico" requerido ayuda={AYUDA_CORREO} error={errores.correo_titular}>
            <input
              id="correo_titular"
              name="correo_titular"
              type="email"
              autoComplete="email"
              spellCheck={false}
              value={valores.correo_titular}
              onChange={(e) => actualizar("correo_titular", e.target.value)}
              {...atributosCampo("correo_titular", AYUDA_CORREO, errores.correo_titular)}
            />
          </CampoFormulario>

          <CampoFormulario id="descripcion" etiqueta="Descripción de la solicitud" requerido ayuda={ayudaDescripcion} error={errores.descripcion}>
            <textarea
              id="descripcion"
              name="descripcion"
              rows={5}
              value={valores.descripcion}
              onChange={(e) => actualizar("descripcion", e.target.value)}
              {...atributosCampo("descripcion", ayudaDescripcion, errores.descripcion)}
            />
          </CampoFormulario>

          <div className="campo">
            <label htmlFor="politica_aceptada" className={`casilla ${s.casillaPolitica}`}>
              <input
                id="politica_aceptada"
                name="politica_aceptada"
                type="checkbox"
                checked={valores.politica_aceptada}
                onChange={(e) => actualizar("politica_aceptada", e.target.checked)}
                {...atributosCampo("politica_aceptada", undefined, errores.politica_aceptada)}
              />
              <span>
                Acepto la{" "}
                <a href="/politica-privacidad" target="_blank" rel="noopener">
                  Política de privacidad
                  <span className="sr-only"> (se abre en otra pestaña)</span>
                </a>
                . <span className="marca-requerido">obligatorio</span>
              </span>
            </label>
            {errores.politica_aceptada && (
              <span id={idError("politica_aceptada")} className="error-campo" role="alert">
                {errores.politica_aceptada}
              </span>
            )}
          </div>

          {general && (
            <p className="alerta-login" role="alert">
              <Icono nombre="alerta" /> {general}
            </p>
          )}
          {limiteAlcanzado && !general && <p className="aviso aviso-alerta" role="status">{MENSAJE_LIMITE_ENVIOS}</p>}

          <button type="submit" className="btn btn-primario btn-bloque" disabled={enviando || limiteAlcanzado}>
            {enviando ? "Enviando…" : "Enviar solicitud"}
          </button>
        </form>
      </section>
    </>
  );
}
