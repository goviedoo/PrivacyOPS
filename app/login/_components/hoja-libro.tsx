import { Icono } from "../../_components/iconos";

// Datos de ejemplo (ficticios) de la ficha y su versión enmascarada.
const FILAS = [
  { campo: "Nombre", real: "Camila Rojas Pérez", oculto: "C●●●●● R●●●● P●●●●" },
  { campo: "RUT", real: "12.345.678-5", oculto: "●●.●●●.678-5" },
  { campo: "Correo", real: "camila.rojas@correo.cl", oculto: "c●●●●●●●●●●@correo.cl" },
];

// Página lateral del login, unida al formulario como un libro abierto (solo en escritorio). Muestra una ficha de
// titular cuyos datos se enmascaran uno a uno hasta que aparece el sello de protección; luego el ciclo se repite.
// La animación es solo CSS (globals.css, "ficha-*"); con movimiento reducido la ficha queda quieta, ya protegida.
export function HojaLibro() {
  return (
    <aside className="login-hoja" aria-label="Información de acceso">
      <div className="login-ficha" aria-hidden="true">
        <div className="login-ficha-cabecera">
          <Icono nombre="documento" />
          <span>Ficha del titular</span>
        </div>
        <dl className="login-ficha-datos">
          {FILAS.map((f, i) => (
            <div key={f.campo} className="login-ficha-fila" style={{ "--i": i } as React.CSSProperties}>
              <dt>{f.campo}</dt>
              <dd>
                <span className="login-ficha-real">{f.real}</span>
                <span className="login-ficha-oculto">{f.oculto}</span>
              </dd>
            </div>
          ))}
        </dl>
        <div className="login-ficha-sello">
          <Icono nombre="escudo" />
          Datos protegidos
        </div>
      </div>
      <p className="login-hoja-texto">Cada dato personal que registras queda resguardado y trazable, conforme a la Ley 21.719.</p>
      <div className="login-hoja-pie">
        <p><Icono nombre="candado" /> La sesión expira automáticamente por seguridad.</p>
        <p>¿Problemas para acceder? Contacta al Superadministrador.</p>
      </div>
    </aside>
  );
}
