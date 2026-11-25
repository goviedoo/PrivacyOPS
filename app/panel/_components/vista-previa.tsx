"use client";

// Piezas compartidas de las pantallas en vista previa (sin backend). Trabajan sobre los datos de ejemplo
// de app/panel/_datos/ejemplo.ts: filtran filas ya renderizadas y muestran acciones aún no conectadas.

import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Icono, type NombreIcono } from "../../_components/iconos";
import { MATRIZ, PROBABILIDADES, NIVELES, type Nivel } from "../_datos/ejemplo";

// Botón de una acción que todavía no tiene backend: al pulsarlo lo dice en vez de no hacer nada.
export function AccionPendiente({ children, clase = "btn", icono }: { children: ReactNode; clase?: string; icono?: NombreIcono }) {
  const [aviso, setAviso] = useState(false);
  useEffect(() => {
    if (!aviso) return;
    const t = window.setTimeout(() => setAviso(false), 4000);
    return () => window.clearTimeout(t);
  }, [aviso]);
  return (
    <span className="accion-pendiente">
      <button type="button" className={clase} onClick={() => setAviso(true)}>
        {icono && <Icono nombre={icono} />} {children}
      </button>
      <span className={aviso ? "aviso-pendiente visible" : "aviso-pendiente"} role="status">
        {aviso ? "Vista previa: esta acción aún no está conectada." : ""}
      </span>
    </span>
  );
}

type Selector = { campo: string; etiqueta: string; opciones: readonly string[] };

// Barra de búsqueda y filtros sobre una tabla. Cada <tr> del cuerpo declara data-buscar (texto) y
// data-<campo> por cada selector (varios valores separados por "|"); las filas que no cumplen se ocultan.
export function Filtros({
  busqueda, selectores = [], total, unidad, acciones, children,
}: { busqueda: string; selectores?: Selector[]; total: number; unidad: string; acciones?: ReactNode; children: ReactNode }) {
  const caja = useRef<HTMLDivElement>(null);
  const [texto, setTexto] = useState("");
  const [valores, setValores] = useState<Record<string, string>>({});
  const [visibles, setVisibles] = useState(total);
  const id = useId();

  useEffect(() => {
    const filas = caja.current?.querySelectorAll<HTMLTableRowElement>("tbody tr[data-buscar]") ?? [];
    const q = texto.trim().toLocaleLowerCase("es");
    let n = 0;
    filas.forEach((tr) => {
      const ok =
        (!q || (tr.dataset.buscar ?? "").toLocaleLowerCase("es").includes(q)) &&
        Object.entries(valores).every(([campo, v]) => !v || (tr.dataset[campo] ?? "").split("|").includes(v));
      tr.hidden = !ok;
      if (ok) n++;
    });
    setVisibles(n);
  }, [texto, valores]);

  const activos = texto !== "" || Object.values(valores).some(Boolean);
  return (
    <div ref={caja}>
      <div className="filtros" role="search">
        <label className="campo-buscar" htmlFor={`${id}-q`}>
          <span className="sr-only">Buscar</span>
          <Icono nombre="buscar" />
          <input id={`${id}-q`} type="search" placeholder={busqueda} value={texto} onChange={(e) => setTexto(e.target.value)} />
        </label>
        {selectores.map((s) => (
          <select key={s.campo} aria-label={s.etiqueta} value={valores[s.campo] ?? ""} onChange={(e) => setValores((v) => ({ ...v, [s.campo]: e.target.value }))}>
            <option value="">{s.etiqueta}</option>
            {s.opciones.map((o) => <option key={o} value={o}>{o}</option>)}
          </select>
        ))}
        {activos && (
          <button type="button" className="btn-texto" onClick={() => { setTexto(""); setValores({}); }}>Limpiar filtros</button>
        )}
        {acciones && <div className="filtros-acciones">{acciones}</div>}
      </div>
      {children}
      <div className="pie-tabla">
        {visibles === 0 ? (
          <span>Ningún resultado con estos filtros.</span>
        ) : (
          <span>Mostrando {visibles} de {total} {unidad}</span>
        )}
      </div>
    </div>
  );
}

const CLASE_CELDA: Record<Nivel, string> = { Bajo: "celda-bajo", Medio: "celda-medio", Alto: "celda-alto", Crítico: "celda-critico" };

// Matriz probabilidad × impacto. Con `seleccionable`, un clic clasifica (sólo en pantalla).
export function MatrizRiesgo({
  probabilidad, impacto, seleccionable = false,
}: { probabilidad: Nivel; impacto: Nivel; seleccionable?: boolean }) {
  const [sel, setSel] = useState({ probabilidad, impacto });
  const fila = MATRIZ.find((f) => f.impacto === sel.impacto)!;
  const nivel = fila.celdas[NIVELES.indexOf(sel.probabilidad)];
  const textoProb = PROBABILIDADES[NIVELES.indexOf(sel.probabilidad)];
  return (
    <div className="matriz">
      <div className="matriz-rejilla" role="grid" aria-label="Matriz de riesgo: probabilidad por impacto">
        <span className="matriz-eje" aria-hidden="true">Impacto ↓<br />Prob. →</span>
        {PROBABILIDADES.map((p) => <span key={p} className="matriz-col" role="columnheader">{p}</span>)}
        {MATRIZ.map((f) => (
          <div key={f.impacto} className="matriz-fila" role="row">
            <span className="matriz-imp" role="rowheader">{f.impacto}</span>
            {f.celdas.map((c, i) => {
              const marcada = sel.impacto === f.impacto && sel.probabilidad === NIVELES[i];
              const etiqueta = `Probabilidad ${PROBABILIDADES[i]}, impacto ${f.impacto}: nivel ${c}`;
              return seleccionable ? (
                <button key={i} type="button" role="gridcell" aria-selected={marcada} aria-label={etiqueta}
                  className={`matriz-celda ${CLASE_CELDA[c]}${marcada ? " marcada" : ""}`}
                  onClick={() => setSel({ probabilidad: NIVELES[i], impacto: f.impacto })}>{c}</button>
              ) : (
                <span key={i} role="gridcell" aria-selected={marcada} aria-label={etiqueta}
                  className={`matriz-celda ${CLASE_CELDA[c]}${marcada ? " marcada" : ""}`}>{c}</span>
              );
            })}
          </div>
        ))}
      </div>
      <p className="matriz-resultado">
        Probabilidad {textoProb.toLowerCase()} · impacto {sel.impacto.toLowerCase()}
        <Icono nombre="derecha" />
        <strong className={`texto-${CLASE_CELDA[nivel]}`}>Nivel {nivel.toLowerCase()}</strong>
      </p>
    </div>
  );
}

// Interruptor accesible (role="switch") para ajustes binarios.
export function Interruptor({ etiqueta, inicial = false, ayuda }: { etiqueta: string; inicial?: boolean; ayuda?: string }) {
  const [on, setOn] = useState(inicial);
  const id = useId();
  return (
    <div className="interruptor-campo">
      <div>
        <span id={`${id}-l`} className="interruptor-etiqueta">{etiqueta}</span>
        {ayuda && <span className="ayuda">{ayuda}</span>}
      </div>
      <button type="button" role="switch" aria-checked={on} aria-labelledby={`${id}-l`} className="interruptor" onClick={() => setOn(!on)}>
        <span className="interruptor-texto">{on ? "Activo" : "Inactivo"}</span>
      </button>
    </div>
  );
}
