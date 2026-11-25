import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede, ROLES } from "@/modules/usuarios/permisos";
import { listarUsuarios, type FiltrosUsuarios } from "@/modules/usuarios/servicio";
import { Icono } from "../../_components/iconos";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoCuentaBadge, RolBadge } from "../_components/insignias";
import { EstadoVacio } from "../_components/estado";
import { fechaHora } from "../_components/fecha";
import { rolEtiqueta } from "../_components/etiquetas";
import { enUrlParams } from "../_components/params";
import { leerTexto } from "@/lib/query";
import { MatrizPermisos } from "./_components/matriz-permisos";

// Mensajes de confirmación tras guardar (parámetro ?aviso=). Lista cerrada: nada de texto libre desde la URL.
const AVISOS: Record<string, string> = {
  creado: "Usuario creado. Ya aparece en el listado.",
  actualizado: "Cambios guardados.",
  activada: "Cuenta activada. Puede volver a iniciar sesión.",
  desactivada: "Cuenta desactivada. No podrá iniciar sesión.",
};

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-04: listado de cuentas con búsqueda y filtros enlazables (GET). Requiere cuentas · consultar.
export default async function Usuarios({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "cuentas", "consultar"))) return <AccesoDenegado />;

  const sp = enUrlParams(await searchParams);
  const q = leerTexto(sp, "q", 120).valor ?? "";
  const tipoRol = ROLES.find((r) => r === leerTexto(sp, "tipo_rol").valor);
  const activoTexto = leerTexto(sp, "activo").valor;
  const activo = activoTexto === "true" ? true : activoTexto === "false" ? false : undefined;

  const filtros: FiltrosUsuarios = {
    ...(q && { q }),
    ...(tipoRol && { tipo_rol: tipoRol }),
    ...(activo !== undefined && { activo }),
  };
  const hayFiltros = Object.keys(filtros).length > 0;
  const usuarios = await listarUsuarios(prisma, filtros);
  const activas = usuarios.filter((u) => u.activo).length;
  const puedeGestionar = puede(sesion.rol, "cuentas", "gestionar");
  const aviso = AVISOS[leerTexto(sp, "aviso").valor ?? ""];

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Administración</span>
          <h1>Usuarios y roles</h1>
          <p className="muted">Cuentas internas de la plataforma y su rol de acceso.</p>
        </div>
      </div>

      {aviso && <p className="aviso aviso-ok" role="status" aria-live="polite">{aviso}</p>}

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Usuarios internos</h2>
            <p className="muted">Mostrando {usuarios.length} cuentas · {activas} activas · Roles Auditor (1) y Operativo (2)</p>
          </div>
          {puedeGestionar && (
            <Link className="btn btn-primario" href="/panel/usuarios/nuevo"><Icono nombre="mas" /> Nuevo usuario</Link>
          )}
        </div>

        <form className="barra-filtros" method="get" action="/panel/usuarios" role="search">
          <div className="busqueda">
            <label htmlFor="q">Buscar por nombre o correo</label>
            <input id="q" name="q" type="search" defaultValue={q} placeholder="Buscar nombre o correo" maxLength={120} />
          </div>
          <div>
            <label htmlFor="tipo_rol">Rol</label>
            <select id="tipo_rol" name="tipo_rol" defaultValue={tipoRol ?? ""}>
              <option value="">Todos los roles</option>
              {ROLES.map((r) => (
                <option key={r} value={r}>{rolEtiqueta(r, { numerado: true })}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="activo">Estado</label>
            <select id="activo" name="activo" defaultValue={activo === undefined ? "" : String(activo)}>
              <option value="">Todos los estados</option>
              <option value="true">Activos</option>
              <option value="false">Inactivos</option>
            </select>
          </div>
          <button className="btn btn-primario" type="submit">Filtrar</button>
          {hayFiltros && <Link className="btn" href="/panel/usuarios">Limpiar filtros</Link>}
        </form>

        {usuarios.length === 0 ? (
          <EstadoVacio icono="usuarios">
            {hayFiltros ? "Ninguna cuenta coincide con los filtros." : "Aún no hay cuentas internas."}
          </EstadoVacio>
        ) : (
          <div className="tabla-scroll">
            <table className="tabla tabla-apilable">
              <caption className="sr-only">Usuarios internos</caption>
              <thead>
                <tr>
                  <th scope="col">Nombre</th>
                  <th scope="col">Correo</th>
                  <th scope="col">Rol</th>
                  <th scope="col">Estado</th>
                  <th scope="col">Último acceso</th>
                  {puedeGestionar && <th scope="col">Acciones</th>}
                </tr>
              </thead>
              <tbody>
                {usuarios.map((u) => (
                  <tr key={u.usuario_id}>
                    <td data-label="Nombre" className="actividad celda-principal">{u.nombre}</td>
                    <td data-label="Correo" className="valor-largo">{u.correo_electronico}</td>
                    <td data-label="Rol"><RolBadge rol={u.tipo_rol} /></td>
                    <td data-label="Estado"><EstadoCuentaBadge activo={u.activo} /></td>
                    <td data-label="Último acceso" className="numero">{fechaHora(u.ultimo_acceso)}</td>
                    {puedeGestionar && (
                      <td className="celda-accion">
                        <Link className="btn" href={`/panel/usuarios/${u.usuario_id}`} aria-label={`Editar a ${u.nombre}`}>Editar</Link>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="nota-tarjeta">El Superadministrador se aprovisiona en la configuración inicial. La desactivación es lógica y no elimina la cuenta.</p>
      </section>

      <MatrizPermisos />
    </>
  );
}
