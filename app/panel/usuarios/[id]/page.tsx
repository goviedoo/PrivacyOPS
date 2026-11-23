import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada } from "@/modules/usuarios/permisos";
import { obtenerUsuario } from "@/modules/usuarios/servicio";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { FormularioUsuario } from "../_components/formulario-usuario";
import { EstadoCuenta } from "../_components/estado-cuenta";

type Props = { params: Promise<{ id: string }> };

// HU-04: edición de datos, rol y estado de una cuenta. Requiere cuentas · gestionar.
export default async function EditarUsuario({ params }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "cuentas", "gestionar"))) return <AccesoDenegado />;

  const { id } = await params;
  const usuario = await obtenerUsuario(prisma, id);
  if (!usuario) notFound();
  const esPropia = usuario.usuario_id === sesion.usuarioId;

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/usuarios">← Usuarios y roles</Link></span>
          <h1>Editar usuario</h1>
          <p className="muted">{usuario.nombre} · {usuario.correo_electronico}</p>
        </div>
      </div>
      <section className="tarjeta">
        <h2>Datos de la cuenta</h2>
        <FormularioUsuario modo="edicion" usuario={usuario} />
      </section>
      <section className="tarjeta">
        <h2>Estado de la cuenta</h2>
        <EstadoCuenta usuario={usuario} esPropia={esPropia} />
      </section>
    </>
  );
}
