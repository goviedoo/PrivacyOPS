import { MATRIZ, MODULOS, ROLES, type Accion, type Modulo, type Rol } from "@/modules/usuarios/permisos";
import { NOMBRE_MODULO, rolEtiqueta } from "../../_components/etiquetas";

// Texto de la celda según la matriz de permisos (permisos.ts es la fuente). "Total" es gestión del Superadministrador y del DPO.
function celda(rol: Rol, modulo: Modulo): string {
  const acciones: readonly Accion[] = MATRIZ[rol][modulo];
  if (acciones.includes("gestionar")) return rol === "SUPERADMIN" || rol === "DPO" ? "Total" : "Gestión";
  if (acciones.includes("consultar")) return "Consulta";
  return "—";
}

// HU-05 criterio 3: matriz de permisos del MVP por módulo y rol.
export function MatrizPermisos() {
  return (
    <section className="tarjeta tarjeta-tabla">
      <div className="cabecera-tarjeta">
        <div>
          <h2>Matriz de permisos por rol</h2>
          <p className="muted">El dashboard es de consulta para Auditor y Operativo. Toda acción no permitida se oculta o deshabilita.</p>
        </div>
      </div>
      <div className="tabla-scroll">
        <table className="tabla">
          <caption className="sr-only">Permisos por módulo y rol</caption>
          <thead>
            <tr>
              <th scope="col">Módulo</th>
              {ROLES.map((r) => (
                <th scope="col" key={r}>{rolEtiqueta(r, { numerado: true })}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {MODULOS.map((m) => (
              <tr key={m}>
                <td className="actividad">{NOMBRE_MODULO[m]}</td>
                {ROLES.map((r) => (
                  <td key={r}>{celda(r, m)}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
