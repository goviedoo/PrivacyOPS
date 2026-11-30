import Link from "next/link";
import { Logo } from "../../_components/iconos";
import s from "./publico.module.css";

// Cabecera y pie de las páginas públicas (sin sesión). No muestra la navegación del panel.
export function CabeceraPublica() {
  return (
    <header className={s.cabecera}>
      <div className="marca">
        <Logo />
        <div>
          <div className="marca-nombre">DataLexIA</div>
          <div className="marca-sub">Privacy OPS</div>
        </div>
      </div>
      <div className={s.derecha}>
        <nav className={s.nav} aria-label="Sitio público">
          <Link href="/ejercer-derechos">Tus derechos</Link>
          <Link href="/consentimiento">Tus consentimientos</Link>
          <Link href="/politica-privacidad">Política de privacidad</Link>
        </nav>
        <Link href="/login" className="btn btn-pill">Acceso administrador</Link>
      </div>
    </header>
  );
}

export function PiePublico() {
  return <footer className={s.pie}>© 2026 DataLexIA Compliance &amp; Solutions · PRIVACY OPS MVP v2</footer>;
}
