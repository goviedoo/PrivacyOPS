import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { COOKIE, sesionActual } from "@/lib/auth";

async function cerrarSesion() {
  "use server";
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// Módulos del MVP aún sin ruta: se muestran deshabilitados.
const PENDIENTES = ["Inicio", "Incidentes", "Reportes de mitigación", "Riesgos y KPIs", "Usuarios y roles", "Auditoría"];

const ROL_TEXTO: Record<string, string> = { OPERATIVO: "Operativo", AUDITOR: "Auditor" };

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await sesionActual();
  if (!sesion) redirect("/login");
  return (
    <div className="panel">
      <aside className="sidebar">
        <div className="marca">
          <div className="marca-logo" aria-hidden="true">DL</div>
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Admin</div>
          </div>
        </div>
        <nav className="nav">
          {PENDIENTES.map((n) => (
            <span key={n} className="deshabilitado" aria-disabled="true">{n}</span>
          ))}
          <a href="/panel/rat">Registro de tratamientos (RAT)</a>
          <a href="/panel/arco">Solicitudes ARCO+</a>
        </nav>
        <form action={cerrarSesion} className="sidebar-pie">
          <button>Cerrar sesión</button>
        </form>
      </aside>
      <div className="principal">
        <div className="topbar">
          <span className="sesion-rol">Sesión: {ROL_TEXTO[sesion.rol] ?? sesion.rol}</span>
        </div>
        {children}
      </div>
    </div>
  );
}
