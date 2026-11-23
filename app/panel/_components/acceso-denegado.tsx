// HU-05: vista para un rol sin permiso sobre el módulo. No muestra datos del módulo.
export function AccesoDenegado() {
  return (
    <section className="tarjeta">
      <h1>Acceso denegado</h1>
      <p className="muted">Tu rol no tiene permiso para ver esta sección. Si lo necesitas, contacta al Superadministrador.</p>
    </section>
  );
}
