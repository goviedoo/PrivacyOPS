import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { COOKIE, sesionActual } from "@/lib/auth";
import { Icono, Logo, type NombreIcono } from "../_components/iconos";

async function cerrarSesion() {
  "use server";
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// Módulos del MVP aún sin ruta: se muestran deshabilitados.
const PENDIENTES: { n: string; i: NombreIcono }[] = [
  { n: "Inicio", i: "inicio" },
  { n: "Incidentes", i: "alerta" },
  { n: "Reportes de mitigación", i: "herramienta" },
  { n: "Riesgos y KPIs", i: "grafico" },
  { n: "Usuarios y roles", i: "usuarios" },
  { n: "Auditoría", i: "historial" },
];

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
          <div className="nav-titulo">Cumplimiento</div>
          <a href="/panel/rat" aria-current="page">
            <Icono nombre="documento" /> Registro de tratamientos
          </a>
          <a href="/panel/arco">
            <Icono nombre="bandeja" /> Solicitudes ARCO+
          </a>
          <div className="nav-titulo">Próximamente</div>
          {PENDIENTES.map(({ n, i }) => (
            <span key={n} className="nav-item deshabilitado" aria-disabled="true">
              <Icono nombre={i} /> {n}
            </span>
          ))}
        </nav>
        <div className="sidebar-pie">
          <div className="usuario-chip">
            <div className="avatar" aria-hidden="true">AD</div>
            <div>
              <div className="usuario-nombre">Administrador</div>
              <div className="usuario-rol">{sesion.rol}</div>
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
            <Icono nombre="derecha" className="icono" />
            <strong>Registro de tratamientos (RAT)</strong>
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
