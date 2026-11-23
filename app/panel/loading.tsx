import { EstadoCargando } from "./_components/estado";

// Estado de carga de las secciones del panel (dentro del layout, la barra lateral sigue visible).
export default function Cargando() {
  return (
    <section className="tarjeta">
      <EstadoCargando />
    </section>
  );
}
