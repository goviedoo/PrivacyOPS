"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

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
      <div className="login-tarjeta">
        <div className="marca">
          <div className="marca-logo" aria-hidden="true" />
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Privacy OPS · Backoffice</div>
          </div>
        </div>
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
            <input id="password" name="password" type="password" autoComplete="current-password" />
            {errors.password && <span className="error-campo" role="alert">{errors.password}</span>}
          </div>
          {general && <p className="error-campo" role="alert">{general}</p>}
          <button className="btn btn-primario btn-pill btn-bloque" disabled={enviando}>Iniciar sesión</button>
        </form>
        <p className="login-pie login-estado">La sesión expira automáticamente por seguridad.</p>
        <div className="login-separador" />
        <p className="login-pie">¿Problemas para acceder? Contacta al Superadministrador.</p>
        <div className="centrado">
          <span className="badge badge-info etiqueta-pill">Solo usuarios internos</span>
        </div>
      </div>
      <p className="login-copia">© 2026 DataLexIA Compliance &amp; Solutions · PRIVACY OPS MVP v2</p>
    </main>
  );
}
