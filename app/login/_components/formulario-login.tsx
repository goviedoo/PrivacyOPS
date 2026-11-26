"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icono, Logo } from "../../_components/iconos";
import { enviarJson, erroresDe } from "../../panel/_components/api-cliente";
import { DEMO, DEMO_LOGIN } from "@/lib/demo";

// Motivos de redirección a login que se explican al usuario (HU-02 criterio 4).
const AVISO_MOTIVO: Record<string, string> = {
  "sesion-finalizada": "Tu sesión finalizó. Inicia sesión de nuevo.",
};

// Formulario de acceso. `motivo` viene de la URL (?motivo=) y lo resuelve la página en servidor.
export function FormularioLogin({ motivo }: { motivo?: string }) {
  const router = useRouter();
  const aviso = motivo ? AVISO_MOTIVO[motivo] : undefined;
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);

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
    } finally {
      setEnviando(false);
    }
  }

  return (
    <main className="login">
      <section className="login-marca">
        <div className="marca">
          <Logo />
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Privacy OPS · Backoffice</div>
          </div>
        </div>
        <div className="login-hero">
          <h2>Gestión de privacidad y protección de datos, en un solo lugar.</h2>
          <p>Registra, revisa y valida las actividades de tratamiento conforme a la Ley 21.719.</p>
          <ul className="login-puntos">
            <li><Icono nombre="documento" /> Registro de actividades de tratamiento (RAT)</li>
            <li><Icono nombre="balanza" /> Sugerencia y confirmación de base de licitud</li>
            <li><Icono nombre="historial" /> Trazabilidad completa con auditoría</li>
          </ul>
        </div>
        <p className="login-copia">© 2026 DataLexIA Compliance &amp; Solutions · PRIVACY OPS MVP v2</p>
      </section>
      <section className="login-form">
        <div className="login-tarjeta">
          <h1>Iniciar sesión</h1>
          <p className="muted">Acceso exclusivo para usuarios internos de la organización.</p>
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
            <button className="btn btn-primario btn-bloque" disabled={enviando}>{enviando ? "Ingresando…" : "Iniciar sesión"}</button>
          </form>
          <p className="login-pie login-estado"><Icono nombre="candado" /> La sesión expira automáticamente por seguridad.</p>
          <div className="login-separador" />
          <p className="login-pie">¿Problemas para acceder? Contacta al Superadministrador.</p>
          <div className="centrado">
            <span className="badge badge-info etiqueta-pill">Solo usuarios internos</span>
          </div>
        </div>
      </section>
    </main>
  );
}
