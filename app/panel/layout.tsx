import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { cerrarSesionDe, COOKIE, sesionActual } from "@/lib/auth";
import { MODULOS, puede } from "@/modules/usuarios/permisos";
import { Icono, Logo, type NombreIcono } from "../_components/iconos";
import { MigasSeccion, NavPanel } from "./_components/navegacion";
import { ROL_TEXTO } from "./_components/etiquetas";
import { Avatar } from "./_components/avatar";

async function cerrarSesion() {
  "use server";
  const sesion = await sesionActual();
  if (sesion) await cerrarSesionDe(sesion.usuarioId); // HU-02: invalida en servidor y audita
  (await cookies()).delete(COOKIE);
  redirect("/login");
}

// Módulos del MVP aún sin ruta: se muestran deshabilitados.
const PENDIENTES: { n: string; i: NombreIcono }[] = [
  { n: "Incidentes", i: "alerta" },
  { n: "Reportes de mitigación", i: "herramienta" },
  { n: "Riesgos y KPIs", i: "grafico" },
];

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  const sesion = await sesionActual();
  if (!sesion) {
    // Con cookie pero sin sesión válida: la sesión caducó o se revocó. Se avisa en el login (HU-02 criterio 4).
    // Sin cookie (nunca inició sesión) es un acceso normal: login sin aviso.
    const tieneCookie = (await cookies()).has(COOKIE);
    redirect(tieneCookie ? "/login?motivo=sesion-finalizada" : "/login");
  }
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
          {/* HU-05 criterio 5: solo se muestran los módulos con permiso de consulta para el rol. */}
          <NavPanel modulos={MODULOS.filter((m) => puede(sesion.rol, m, "consultar"))} />
          <div className="nav-titulo">Próximamente</div>
          {PENDIENTES.map(({ n, i }) => (
            <span key={n} className="nav-item deshabilitado" aria-disabled="true">
              <Icono nombre={i} /> {n}
            </span>
          ))}
        </nav>
        <div className="sidebar-pie">
          <div className="usuario-chip">
            <Avatar nombre={sesion.nombre} />
            <div>
              <div className="usuario-nombre">{sesion.nombre || "Administrador"}</div>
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
            <Avatar nombre={sesion.nombre} />
          </div>
        </header>
        <main className="contenido">{children}</main>
      </div>
    </div>
  );
}
