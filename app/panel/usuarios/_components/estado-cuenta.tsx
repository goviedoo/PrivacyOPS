"use client";

import { useActionState, useState } from "react";
import type { UsuarioVista } from "@/modules/usuarios/servicio";
import type { ResultadoAccion } from "@/lib/acciones";
import { cambiarEstadoCuenta } from "../actions";

// Activar o desactivar una cuenta (HU-04 criterio 5). Siempre pide confirmación explícita.
// No se ofrece desactivar la propia cuenta (HU-04 criterio 7); la acción lo rechaza igualmente (servicio).
export function EstadoCuenta({ usuario, esPropia }: { usuario: UsuarioVista; esPropia: boolean }) {
  const [confirmando, setConfirmando] = useState(false);
  const activar = !usuario.activo;
  const [resultado, accion, enviando] = useActionState<ResultadoAccion | null, FormData>(
    cambiarEstadoCuenta.bind(null, usuario.usuario_id, activar),
    null,
  );
  // Éxito: la acción redirige al listado con ?aviso= (cierra el diálogo al desmontarse).
  const error = resultado && !resultado.ok ? (resultado.errores?.activo ?? resultado.error ?? "No se pudo cambiar el estado. Intenta nuevamente.") : "";

  return (
    <>
      <p className="muted">
        Estado actual: <strong>{usuario.activo ? "Activa" : "Inactiva"}</strong>. La desactivación es lógica: la cuenta no se elimina, no puede iniciar sesión y sus sesiones activas se cierran.
      </p>
      {esPropia && <p className="muted">No puedes desactivar tu propia cuenta.</p>}
      {error && <p className="aviso aviso-error" role="alert">{error}</p>}

      {!confirmando ? (
        <div className="acciones">
          <button type="button" className={activar ? "btn btn-primario" : "btn btn-peligro"} disabled={esPropia} onClick={() => setConfirmando(true)}>
            {activar ? "Activar cuenta" : "Desactivar cuenta"}
          </button>
        </div>
      ) : (
        <form action={accion} className="confirmacion" role="group" aria-labelledby="confirmar-estado">
          <p id="confirmar-estado">
            <strong>{activar ? `¿Activar la cuenta de ${usuario.nombre}?` : `¿Desactivar la cuenta de ${usuario.nombre}?`}</strong>{" "}
            {activar ? "Podrá volver a iniciar sesión con su rol actual." : "No podrá iniciar sesión y sus sesiones activas se cerrarán."}
          </p>
          <div className="acciones">
            <button type="submit" className={activar ? "btn btn-primario" : "btn btn-peligro"} disabled={enviando}>
              {enviando ? "Guardando…" : activar ? "Sí, activar" : "Sí, desactivar"}
            </button>
            <button type="button" className="btn" disabled={enviando} onClick={() => setConfirmando(false)}>Cancelar</button>
          </div>
        </form>
      )}
    </>
  );
}
