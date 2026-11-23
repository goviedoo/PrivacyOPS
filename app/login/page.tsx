"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Icono, Logo } from "../_components/iconos";

export default function Login() {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [general, setGeneral] = useState("");
  const [enviando, setEnviando] = useState(false);

  async function enviar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setEnviando(true);
    setErrors({});
    setGeneral("");
    const r = await fetch("/api/v1/auth/login", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: f.get("email"), password: f.get("password") }),
    });
    setEnviando(false);
    if (r.ok) return router.push("/panel/rat");
    const data = await r.json();
    setErrors(data.errors ?? {});
    if (!data.errors) setGeneral(data.error ?? "Error al iniciar sesión");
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
          <form onSubmit={enviar}>
            <div className="campo">
              <label htmlFor="email">Correo electrónico</label>
              <input id="email" name="email" type="text" autoComplete="username" placeholder="nombre@datalexia.cl" />
              {errors.email && <span className="error-campo" role="alert">{errors.email}</span>}
            </div>
            <div className="campo">
              <label htmlFor="password">Contraseña</label>
              <input id="password" name="password" type="password" autoComplete="current-password" placeholder="••••••••" />
              {errors.password && <span className="error-campo" role="alert">{errors.password}</span>}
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
