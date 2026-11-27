import Link from "next/link";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { FormularioUsuario } from "../_components/formulario-usuario";

// HU-03: alta de cuenta interna. Requiere cuentas · gestionar.
export default async function NuevoUsuario() {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "cuentas", "gestionar"))) return <AccesoDenegado />;
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/usuarios">← Usuarios y roles</Link></span>
          <h1>Nuevo usuario</h1>
          <p className="muted">Crea una cuenta interna con rol DPO, Auditor (1) u Operativo (2). El Superadministrador no se crea desde aquí.</p>
        </div>
      </div>
      <section className="tarjeta">
        <FormularioUsuario modo="alta" />
      </section>
    </>
  );
}
