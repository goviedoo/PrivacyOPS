import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { COOKIE, sesionActual } from "@/lib/auth";

async function cerrarSesion() {
  "use server";
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// Módulos del MVP aún sin ruta: se muestran deshabilitados.
const PENDIENTES = ["Inicio", "Solicitudes ARCO+", "Incidentes", "Reportes de mitigación", "Riesgos y KPIs", "Usuarios y roles", "Auditoría"];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  if (!(await sesionActual())) redirect("/login");
  return (
    <div className="panel">
      <aside className="sidebar">
        <div className="marca">
          <div className="marca-logo" aria-hidden="true" />
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Admin</div>
          </div>
        </div>
        <nav className="nav">
          {PENDIENTES.map((n) => (
            <span key={n} className="deshabilitado" aria-disabled="true">{n}</span>
          ))}
          <a href="/panel/rat" aria-current="page">Registro de tratamientos (RAT)</a>
        </nav>
        <form action={cerrarSesion} className="sidebar-pie">
          <button>Cerrar sesión</button>
        </form>
      </aside>
      <div className="principal">
        <div className="topbar"><div className="avatar" aria-hidden="true" /></div>
        {children}
      </div>
    </div>
  );
}
