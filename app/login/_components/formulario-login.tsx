"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Icono, Logo } from "../../_components/iconos";
import { RedNeuronal } from "./red-neuronal";
import { HojaLibro } from "./hoja-libro";
import { enviarJson, erroresDe } from "../../panel/_components/api-cliente";
import { DEMO, DEMO_LOGIN } from "@/lib/demo";

// Motivos de redirección a login que se explican al usuario (HU-02 criterio 4).
const AVISO_MOTIVO: Record<string, string> = {
  "sesion-finalizada": "Tu sesión finalizó. Inicia sesión de nuevo.",
};

// Fondo que sigue al mouse: escribe la posición en variables CSS (--mx/--my en %, --px/--py de -1 a 1) y el CSS
// mueve la luz. Un solo frame por movimiento (rAF). Sin mouse (táctil) o con movimiento reducido no se activa.
function useFondoInteractivo<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!matchMedia("(pointer: fine)").matches || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let frame = 0;
    const mover = (e: PointerEvent) => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        const r = el.getBoundingClientRect();
        const x = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1);
        const y = Math.min(Math.max((e.clientY - r.top) / r.height, 0), 1);
        el.style.setProperty("--mx", `${(x * 100).toFixed(1)}%`);
        el.style.setProperty("--my", `${(y * 100).toFixed(1)}%`);
        el.style.setProperty("--px", (x * 2 - 1).toFixed(3));
        el.style.setProperty("--py", (y * 2 - 1).toFixed(3));
      });
    };
    // Al salir, la luz vuelve sola a su posición de reposo (los valores iniciales de @property).
    const salir = () => {
      cancelAnimationFrame(frame);
      for (const v of ["--mx", "--my", "--px", "--py"]) el.style.removeProperty(v);
    };
    el.addEventListener("pointermove", mover);
    el.addEventListener("pointerleave", salir);
    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener("pointermove", mover);
      el.removeEventListener("pointerleave", salir);
    };
  }, []);
  return ref;
}

// Sacudida breve de la tarjeta cuando el acceso falla. Con movimiento reducido no se mueve.
function sacudir(el: HTMLElement | null) {
  if (!el || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  el.animate(
    [{ translate: "0" }, { translate: "-0.5rem" }, { translate: "0.375rem" }, { translate: "-0.1875rem" }, { translate: "0" }],
    { duration: 360, easing: "cubic-bezier(0.16, 1, 0.3, 1)" },
  );
}

// Formulario de acceso. `motivo` viene de la URL (?motivo=) y lo resuelve la página en servidor.
// El libro (formulario + página lateral) es la "zona protegida" de la red de fondo: los puntos lo rodean sin cruzarlo.
export function FormularioLogin({ motivo }: { motivo?: string }) {
  const router = useRouter();
  const aviso = motivo ? AVISO_MOTIVO[motivo] : undefined;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);
  const fondo = useFondoInteractivo<HTMLElement>();
  const libro = useRef<HTMLDivElement>(null);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    setErrors({});
    setGeneral("");
    try {
      const r = await enviarJson("/api/v1/auth/login", "POST", { email: f.get("email"), password: f.get("password") });
      if (r.ok) return router.push("/panel"); // el panel redirige a la vista inicial del rol
      const data = erroresDe(r.data);
      setErrors(data.errors ?? {});
      if (!data.errors) setGeneral(data.error ?? "Error al iniciar sesión");
      sacudir(libro.current);
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login" ref={fondo} data-estado={enviando ? "enviando" : undefined}>
      <RedNeuronal zona={libro} />
      <div className="login-centro">
        <header className="marca login-marca">
          <Logo />
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Privacy OPS · Backoffice</div>
          </div>
        </header>

        <div className="login-libro" ref={libro}>
          <section className="login-tarjeta" aria-labelledby="titulo-login">
            <h1 id="titulo-login">Iniciar sesión</h1>
            <p className="muted">Gestión de privacidad y protección de datos conforme a la Ley 21.719. Acceso exclusivo para usuarios internos.</p>
            {aviso && <p className="aviso aviso-alerta" role="status">{aviso}</p>}
            {/* method="post": si el JavaScript no carga, la contraseña no debe viajar en la URL (GET). */}
            <form method="post" onSubmit={enviar} noValidate>
              <div className="campo">
                <label htmlFor="email">Correo electrónico</label>
                <input id="email" name="email" type="text" defaultValue={DEMO ? DEMO_LOGIN.email : undefined} autoComplete="username" placeholder="nombre@datalexia.cl"
                  aria-invalid={errors.email ? true : undefined} aria-describedby={errors.email ? "email-error" : undefined} />
                {errors.email && <span id="email-error" className="error-campo" role="alert">{errors.email}</span>}
              </div>
              <div className="campo">
                <label htmlFor="password">Contraseña</label>
                <input id="password" name="password" type="password" defaultValue={DEMO ? DEMO_LOGIN.password : undefined} autoComplete="current-password" placeholder="••••••••"
                  aria-invalid={errors.password ? true : undefined} aria-describedby={errors.password ? "password-error" : undefined} />
                {errors.password && <span id="password-error" className="error-campo" role="alert">{errors.password}</span>}
              </div>
              {general && <p className="alerta-login" role="alert"><Icono nombre="alerta" /> {general}</p>}
              <button className="btn btn-primario btn-bloque" disabled={enviando}>
                {enviando && <span className="login-giro" aria-hidden="true" />}
                {enviando ? "Verificando acceso…" : "Iniciar sesión"}
              </button>
            </form>
            <p className="login-volver"><Link href="/">← Volver al sitio público</Link></p>
            {/* En celular la página lateral no se muestra: estos avisos van aquí. */}
            <div className="login-pie-movil">
              <div className="login-separador" />
              <p className="login-pie login-estado"><Icono nombre="candado" /> La sesión expira automáticamente por seguridad.</p>
              <p className="login-pie">¿Problemas para acceder? Contacta al Superadministrador.</p>
            </div>
          </section>
          <HojaLibro />
        </div>

        <p className="login-copia">© 2026 DataLexIA Compliance &amp; Solutions · PRIVACY OPS MVP v2</p>
      </div>
    </main>
  );
}
