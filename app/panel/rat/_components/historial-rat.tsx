import type { EntradaHistorial } from "@/modules/auditoria/historial";
import { describirAccion } from "@/modules/auditoria/etiquetas";
import { leerCambios, type NombresValor } from "@/modules/auditoria/cambios";
import { EstadoVacio } from "../../_components/estado";
import { fechaHora } from "../../_components/fecha";
import { VerCambios } from "../../_components/detalle-cambios";
import { AccionLog, ResultadoLog } from "../../_components/insignias";
import { CAMPOS_RAT } from "./pasos-rat";

// Historial de cambios del RAT (HU-16/HU-34): línea de tiempo con las filas de auditoría de este registro.
// Las filas antiguas (anteriores a guardar valores) solo muestran la acción, sin "Ver cambios".
// nombres: id → nombre de los catálogos (nombresCatalogosRat), para mostrar "Comercial" y no "AREA-3".
export function HistorialRat({ entradas, limite, nombres }: { entradas: EntradaHistorial[]; limite: number; nombres: NombresValor }) {
  return (
    <section className="tarjeta historial-rat" aria-labelledby="titulo-historial">
      <div className="cabecera-tarjeta">
        <div>
          <h2 id="titulo-historial">Historial de cambios</h2>
          <p className="muted">
            {entradas.length >= limite ? `Últimas ${limite} operaciones` : "Operaciones registradas en la auditoría"}, la más reciente primero.
          </p>
        </div>
      </div>
      {entradas.length === 0 ? (
        <EstadoVacio icono="historial">Aún no hay cambios registrados para este RAT.</EstadoVacio>
      ) : (
        <ol className="linea-tiempo">
          {entradas.map((e) => {
            const a = describirAccion(e.accion, CAMPOS_RAT);
            // Resultado distinto de éxito: se marca en la línea (lo normal no lleva insignia).
            const conAlerta = e.resultado !== "EXITO";
            const fecha = fechaHora(e.fecha_hora);
            return (
              <li key={e.auditoria_id} className={conAlerta ? "con-alerta" : undefined}>
                <div className="linea-tiempo-meta">
                  <time dateTime={e.fecha_hora} className="fecha-log">{fecha}</time>
                  <span>{e.usuario_nombre ?? e.usuario_id}</span>
                  {conAlerta && <ResultadoLog resultado={e.resultado} icono={false} />}
                </div>
                <AccionLog a={a} />
                <VerCambios cambios={leerCambios(e.valor_anterior, e.valor_nuevo, CAMPOS_RAT, nombres)} contexto={`${a.nombre}, ${fecha}`} />
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
