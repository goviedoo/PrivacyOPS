"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { SOLI_TIPO } from "@/modules/arco/dominios";
import { ESTADOS_ARCO, correPlazo } from "@/modules/arco/estados";
import {
  FILTROS_BANDEJA_VACIOS,
  MAX_CARACTERES_BUSQUEDA,
  ORDENES,
  aCuerpoBusqueda,
  type FiltrosBandeja,
  type Orden,
  type RespuestaBusquedaArco,
} from "@/modules/arco/busqueda";
import { rangoPagina } from "@/lib/paginacion";
import { enviarJson, erroresDe } from "../../_components/api-cliente";
import { EstadoVacio } from "../../_components/estado";
import { fechaCorta } from "../../_components/fecha";
import { PlazoBadge } from "../../_components/insignias";
import { Icono } from "../../../_components/iconos";
import { ESTADO_ARCO, TONO_ESTADO_ARCO } from "./formato";

type Props = { inicial: RespuestaBusquedaArco; filtrosIniciales: FiltrosBandeja };

const ETIQUETA_ORDEN: Record<Orden, string> = {
  plazo_asc: "Plazo: vence antes primero",
  fecha_asc: "Recibida: más antigua primero",
  fecha_desc: "Recibida: más reciente primero",
  estado_asc: "Estado, A a Z",
  estado_desc: "Estado, Z a A",
};

const ETIQUETA_CAMPO: Record<string, string> = {
  q: "Buscar",
  estado: "Estado",
  tipo: "Tipo de derecho",
  plazo: "Plazo",
  desde: "Recibida desde",
  hasta: "Recibida hasta",
  orden: "Ordenar por",
  page: "Página",
};

// Bandeja de solicitudes ARCO+ (HU-09, HU-14, HU-35). Filtros y búsqueda viajan por POST a la API: el texto buscado
// (caso, nombre o correo) nunca se escribe en la URL. Los filtros sin datos personales sí pueden venir en la URL inicial.
export function BandejaArco({ inicial, filtrosIniciales }: Props) {
  const [filtros, setFiltros] = useState<FiltrosBandeja>(filtrosIniciales);
  const [texto, setTexto] = useState(filtrosIniciales.q);
  const [resultado, setResultado] = useState<RespuestaBusquedaArco>(inicial);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [erroresCampo, setErroresCampo] = useState<Record<string, string>>({});
  // Solo cuenta la última petición: una respuesta lenta no pisa a una más reciente.
  const turno = useRef(0);

  const ahora = new Date(resultado.ahora);
  const hayFiltros = Boolean(filtros.q || filtros.estado || filtros.tipo || filtros.plazo || filtros.desde || filtros.hasta);
  const rango = rangoPagina({ total: resultado.total, page: resultado.page, pageSize: resultado.pageSize });

  async function buscar(f: FiltrosBandeja) {
    const actual = ++turno.current;
    setCargando(true);
    setError("");
    setErroresCampo({});
    const r = await enviarJson("/api/v1/arco/busqueda", "POST", aCuerpoBusqueda(f));
    if (actual !== turno.current) return;
    setCargando(false);
    if (r.ok) {
      setResultado(r.data as RespuestaBusquedaArco);
      return;
    }
    const datos = erroresDe(r.data);
    setErroresCampo(datos.errors ?? {});
    setError(datos.errors ? "Revisa los filtros marcados." : (datos.error ?? "No se pudo completar la búsqueda. Inténtalo de nuevo."));
  }

  // Cambiar un filtro vuelve a la página 1; cambiar de página conserva los filtros.
  function cambiar(cambios: Partial<FiltrosBandeja>, reiniciarPagina = true) {
    const siguiente: FiltrosBandeja = { ...filtros, ...cambios, page: reiniciarPagina ? 1 : (cambios.page ?? filtros.page) };
    setFiltros(siguiente);
    void buscar(siguiente);
  }

  function enviarBusqueda(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    cambiar({ q: texto.trim() });
  }

  function limpiarFiltros() {
    setTexto("");
    cambiar({ q: FILTROS_BANDEJA_VACIOS.q, estado: "", tipo: "", plazo: "", desde: "", hasta: "" });
  }

  const erroresTexto = Object.entries(erroresCampo).map(([campo, mensaje]) => `${ETIQUETA_CAMPO[campo] ?? campo}: ${mensaje}`);

  return (
    <section className="tarjeta tarjeta-tabla">
      <div className="cabecera-tarjeta">
        <div>
          <h2>Cola de solicitudes</h2>
          <p className="muted" role="status" aria-live="polite">
            {cargando ? "Buscando…" : `${resultado.total} ${resultado.total === 1 ? "resultado" : "resultados"}${hayFiltros ? " con los filtros aplicados" : ""}`}
          </p>
        </div>
      </div>

      <form className="barra-filtros" role="search" onSubmit={enviarBusqueda}>
        <div className="busqueda">
          <label htmlFor="arco-buscar">Buscar por caso, nombre o correo</label>
          <input
            id="arco-buscar"
            type="search"
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            maxLength={MAX_CARACTERES_BUSQUEDA}
            placeholder="N.º de caso, nombre o correo"
            autoComplete="off"
          />
        </div>
        <div>
          <label htmlFor="arco-estado">Estado</label>
          <select id="arco-estado" value={filtros.estado} onChange={(e) => cambiar({ estado: e.target.value })}>
            <option value="">Todos los estados</option>
            {ESTADOS_ARCO.map((e) => (
              <option key={e} value={e}>{ESTADO_ARCO[e]}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="arco-tipo">Tipo de derecho</label>
          <select id="arco-tipo" value={filtros.tipo} onChange={(e) => cambiar({ tipo: e.target.value })}>
            <option value="">Todos los derechos</option>
            {SOLI_TIPO.map((t) => (
              <option key={t} value={t}>{t}</option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor="arco-plazo">Plazo</label>
          <select id="arco-plazo" value={filtros.plazo} onChange={(e) => cambiar({ plazo: e.target.value })}>
            <option value="">Todos los plazos</option>
            <option value="por_vencer">Por vencer</option>
            <option value="vencida">Vencidas</option>
          </select>
        </div>
        <div>
          <label htmlFor="arco-desde">Recibida desde</label>
          <input id="arco-desde" type="date" value={filtros.desde} onChange={(e) => cambiar({ desde: e.target.value })} />
        </div>
        <div>
          <label htmlFor="arco-hasta">Recibida hasta</label>
          <input id="arco-hasta" type="date" value={filtros.hasta} onChange={(e) => cambiar({ hasta: e.target.value })} />
        </div>
        <div>
          <label htmlFor="arco-orden">Ordenar por</label>
          <select id="arco-orden" value={filtros.orden} onChange={(e) => cambiar({ orden: e.target.value as Orden })}>
            {ORDENES.map((o) => (
              <option key={o} value={o}>{ETIQUETA_ORDEN[o]}</option>
            ))}
          </select>
        </div>
        <button className="btn btn-primario" type="submit" disabled={cargando}>Buscar</button>
        {hayFiltros && (
          <button className="btn" type="button" onClick={limpiarFiltros} disabled={cargando}>Limpiar filtros</button>
        )}
      </form>

      {error && <p className="aviso aviso-error" role="alert">{error}{erroresTexto.length > 0 && ` ${erroresTexto.join(" · ")}`}</p>}

      {resultado.total === 0 ? (
        <EstadoVacio icono="bandeja">
          {hayFiltros ? "Ninguna solicitud coincide con los filtros." : "No hay solicitudes ARCO registradas."}
          {hayFiltros && (
            <>
              {" "}
              <button className="btn btn-pill" type="button" onClick={limpiarFiltros}>Limpiar filtros</button>
            </>
          )}
        </EstadoVacio>
      ) : (
        <>
          <p className="muted pista-scroll">Desliza la tabla horizontalmente para ver todas las columnas.</p>
          <div className="tabla-contenedor" aria-busy={cargando}>
            <table className="tabla tabla-apilable">
              <caption className="sr-only">Solicitudes ARCO+ · {resultado.total} resultados</caption>
              <thead>
                <tr>
                  <th scope="col">Caso</th>
                  <th scope="col">Derecho</th>
                  <th scope="col">Responsable</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Recibida</th>
                  <th scope="col">Plazo</th>
                  <th scope="col">Gestión</th>
                  <th scope="col">Acciones</th>
                </tr>
              </thead>
              <tbody>
                {resultado.items.map((s) => (
                  <tr key={s.solicitud_arco_id}>
                    <td data-label="Caso" className="id celda-principal">
                      <Link href={`/panel/arco/${s.solicitud_arco_id}`}>{s.numero_caso}</Link>
                    </td>
                    <td data-label="Derecho" className="actividad">{s.soli_tipo}</td>
                    <td data-label="Responsable">{s.responsable?.nombre ?? "—"}</td>
                    <td data-label="Estado"><span className={TONO_ESTADO_ARCO[s.estado_arco_id] ?? "badge"}>{ESTADO_ARCO[s.estado_arco_id] ?? s.estado_arco_id}</span></td>
                    <td data-label="Recibida" className="numero">{fechaCorta(s.fecha_hora_creacion)}</td>
                    <td data-label="Plazo">
                      <PlazoBadge
                        limite={s.fecha_hora_limite ? new Date(s.fecha_hora_limite) : null}
                        vencido={s.plazo_vencido}
                        ahora={ahora}
                        cerrada={!correPlazo(s.estado_arco_id)}
                        porVencer={s.plazo_por_vencer}
                      />
                    </td>
                    <td data-label="Gestión">
                      {s.activo ? (
                        <span className="gestion gestion-tomada"><Icono nombre="candado" /> En gestión</span>
                      ) : (
                        <span className="gestion">Disponible</span>
                      )}
                    </td>
                    <td className="celda-accion">
                      <Link className="btn btn-pill" href={`/panel/arco/${s.solicitud_arco_id}`} aria-label={`Ver solicitud ${s.numero_caso}`}>Ver</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="paginacion" aria-label="Paginación de solicitudes">
            <span className="muted">
              Mostrando {rango.desde}–{rango.hasta} de {resultado.total} · Página {resultado.page} de {resultado.paginas}
            </span>
            <div className="botones">
              <button className="btn btn-pill" type="button" disabled={cargando || rango.anterior === null} onClick={() => cambiar({ page: rango.anterior ?? 1 }, false)}>
                Anterior
              </button>
              <button className="btn btn-pill" type="button" disabled={cargando || rango.siguiente === null} onClick={() => cambiar({ page: rango.siguiente ?? resultado.page }, false)}>
                Siguiente
              </button>
            </div>
          </nav>
        </>
      )}
    </section>
  );
}
