import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { COOKIE, sesionActual } from "@/lib/auth";
import { Icono, Logo } from "../_components/iconos";
import { MigasSeccion, NavPanel } from "./_components/navegacion";

const ROL_TEXTO: Record<string, string> = { OPERATIVO: "Operativo", AUDITOR: "Auditor" };

async function cerrarSesion() {
  "use server";
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await sesionActual();
  if (!sesion) redirect("/login");
  return (
    <div className="panel">
      <aside className="sidebar">
        <div className="marca">
          <Logo />
          <div>
            <div className="marca-nombre">DataLexIA</div>
            <div className="marca-sub">Privacy OPS · Admin</div>
          </div>
        </div>
        <nav className="nav">
          <NavPanel />
        </nav>
        <div className="sidebar-pie">
          <div className="usuario-chip">
            <div className="avatar" aria-hidden="true">AD</div>
            <div>
              <div className="usuario-nombre">Administrador</div>
              <div className="usuario-rol">{ROL_TEXTO[sesion.rol] ?? sesion.rol}</div>
            </div>
          </div>
          <form action={cerrarSesion}>
            <button><Icono nombre="salir" /> Cerrar sesión</button>
          </form>
        </div>
      </aside>
      <div className="principal">
        <header className="topbar">
          <div className="migas">
            <span>Privacy OPS</span>
            <MigasSeccion />
          </div>
          <div className="topbar-acciones">
            <span className="badge badge-exito">Ley 21.719</span>
            <div className="avatar" aria-hidden="true">AD</div>
          </div>
        </header>
        <main className="contenido">{children}</main>
      </div>
    </div>
  );
}
