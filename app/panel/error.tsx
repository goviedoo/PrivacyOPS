"use client";

import { ErrorCarga } from "./_components/estado";

// Error de las secciones del panel: muestra un aviso con reintento y no expone detalles técnicos.
export default function ErrorPanel({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <ErrorCarga reset={reset} />;
}
