// Iniciales del usuario de la sesión (dos primeras palabras). Sin nombre → guion: no se inventan datos.
export function iniciales(nombre: string | null | undefined): string {
  const palabras = (nombre ?? "").trim().split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return "—";
  return palabras
    .slice(0, 2)
    .map((p) => Array.from(p)[0].toUpperCase())
    .join("");
}

export function Avatar({ nombre }: { nombre: string | null | undefined }) {
  return <div className="avatar" aria-hidden="true">{iniciales(nombre)}</div>;
}
