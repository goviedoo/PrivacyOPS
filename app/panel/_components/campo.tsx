"use client";

import { useEffect, useRef, type ReactNode } from "react";

// Ids derivados del id del control: ayuda y error tienen id propio para aria-describedby (H3).
export const idAyuda = (id: string) => `${id}-ayuda`;
export const idError = (id: string) => `${id}-error`;

export function describirPor(id: string, ayuda?: string, error?: string): string | undefined {
  const ids = [ayuda && idAyuda(id), error && idError(id)].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}

type Props = {
  id: string;
  etiqueta: string;
  requerido: boolean;
  ayuda?: string;
  error?: string;
  children: ReactNode;
  className?: string;
  // Marca junto a la etiqueta. Por defecto "obligatorio"/"opcional" según `requerido`; null = sin marca.
  marca?: string | null;
  // Contenido previo a la etiqueta (p. ej. un rótulo de grupo).
  extra?: ReactNode;
};

// Campo de formulario: <label> asociado al control, ayuda y error con id. El control recibe `atributosCampo` (aria-invalid y
// aria-describedby). El error se anuncia con role="alert".
export function CampoFormulario({ id, etiqueta, requerido, ayuda, error, children, className = "campo", marca, extra }: Props) {
  const textoMarca = marca === undefined ? (requerido ? "obligatorio" : "opcional") : marca;
  return (
    <div className={className}>
      {extra}
      <label htmlFor={id}>
        {etiqueta}
        {textoMarca && <span className="marca-requerido"> {textoMarca}</span>}
      </label>
      {ayuda && <span id={idAyuda(id)} className="ayuda">{ayuda}</span>}
      {children}
      {error && <span id={idError(id)} className="error-campo" role="alert">{error}</span>}
    </div>
  );
}

// Atributos ARIA para el control: aria-invalid si hay error y aria-describedby con la ayuda y el error.
export function atributosCampo(id: string, ayuda: string | undefined, error: string | undefined) {
  return {
    "aria-invalid": error ? (true as const) : undefined,
    "aria-describedby": describirPor(id, ayuda, error),
  };
}

// Tras un envío con errores, enfoca el primer control marcado con aria-invalid dentro del contenedor (H3).
// Se dispara solo cuando cambia el objeto de errores (cada envío crea uno nuevo).
export function useFocoErrores<T extends HTMLElement>(errores: Record<string, string>) {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (Object.keys(errores).length === 0) return;
    const primero = ref.current?.querySelector<HTMLElement>('[aria-invalid="true"]');
    primero?.focus();
  }, [errores]);
  return ref;
}
