import { Icono, type NombreIcono } from "../../_components/iconos";

// Estados de las listas: vacío, cargando y error. Se usan desde server components y desde error.tsx (cliente).
export function EstadoVacio({ children, icono = "documento" }: { children: React.ReactNode; icono?: NombreIcono }) {
  return (
    <div className="vacio">
      <Icono nombre={icono} />
      <p>{children}</p>
    </div>
  );
}

export function EstadoCargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="vacio" role="status" aria-live="polite">
      <p>{texto}</p>
    </div>
  );
}

export function ErrorCarga({ reset }: { reset: () => void }) {
  return (
    <section className="tarjeta" role="alert">
      <h2>No pudimos cargar esta sección</h2>
      <p className="muted">Intenta de nuevo. Si el problema continúa, contacta al Superadministrador.</p>
      <div className="acciones">
        <button type="button" className="btn" onClick={reset}>Reintentar</button>
      </div>
    </section>
  );
}
