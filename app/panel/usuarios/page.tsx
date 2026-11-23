import { Icono } from "../../_components/iconos";
import { CabeceraVistaPrevia } from "../_components/cabecera";
import { AccionPendiente, Filtros } from "../_components/vista-previa";
import { PERMISOS, ROLES, USUARIOS, type Permiso } from "../_datos/ejemplo";

const iniciales = (n: string) => n.split(" ").filter(Boolean).slice(0, 2).map((p) => p[0]).join("").toUpperCase();
const CLASE_PERMISO: Record<Permiso, string> = { Total: "permiso-total", Gestión: "permiso-gestion", Consulta: "permiso-consulta", "—": "permiso-no" };

export default function Usuarios() {
  const activos = USUARIOS.filter((u) => u.activo).length;
  const porRol = ROLES.map((r) => `${r} (${USUARIOS.filter((u) => u.rol === r).length})`).join(" · ");

  return (
    <>
      <CabeceraVistaPrevia
        titulo="Usuarios y roles"
        descripcion="Cuentas internas del backoffice y lo que cada rol puede hacer."
        acciones={<AccionPendiente clase="btn btn-primario" icono="mas">Nuevo usuario</AccionPendiente>}
      />

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Usuarios internos</h2>
            <p className="muted">{USUARIOS.length} cuentas · {activos} activas · {porRol}</p>
          </div>
        </div>
        <Filtros
          busqueda="Buscar nombre o correo"
          total={USUARIOS.length}
          unidad="usuarios"
          selectores={[
            { campo: "rol", etiqueta: "Todos los roles", opciones: ROLES },
            { campo: "estado", etiqueta: "Todos los estados", opciones: ["Activo", "Inactivo"] },
          ]}
        >
          <div className="tabla-contenedor">
            <table className="tabla">
              <thead>
                <tr><th>Usuario</th><th>Rol</th><th>Estado</th><th>Último acceso</th><th aria-label="Acciones" /></tr>
              </thead>
              <tbody>
                {USUARIOS.map((u) => (
                  <tr key={u.correo} data-buscar={`${u.nombre} ${u.correo}`} data-rol={u.rol} data-estado={u.activo ? "Activo" : "Inactivo"} className={u.activo ? undefined : "fila-inactiva"}>
                    <td>
                      <div className="persona">
                        <span className="avatar" aria-hidden="true">{iniciales(u.nombre)}</span>
                        <span><strong>{u.nombre}</strong><small>{u.correo}</small></span>
                      </div>
                    </td>
                    <td>{u.rol === "Superadministrador" ? <span className="badge badge-info sin-punto"><Icono nombre="escudo" /> {u.rol}</span> : u.rol}</td>
                    <td>{u.activo ? <span className="badge badge-exito">Activo</span> : <span className="badge">Inactivo</span>}</td>
                    <td className="numero">{u.acceso}</td>
                    <td className="chevron"><AccionPendiente clase="btn-icono" icono="editar"><span className="sr-only">Editar {u.nombre}</span></AccionPendiente></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Filtros>
      </section>
      <p className="nota-pie"><Icono nombre="info" /> El Superadministrador se aprovisiona en la configuración inicial. Desactivar una cuenta no la elimina.</p>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Matriz de permisos por rol</h2>
            <p className="muted">Toda acción no permitida se oculta o se deshabilita en la interfaz.</p>
          </div>
        </div>
        <div className="tabla-contenedor">
          <table className="tabla tabla-permisos">
            <thead>
              <tr><th>Módulo</th>{ROLES.map((r) => <th key={r}>{r}</th>)}</tr>
            </thead>
            <tbody>
              {PERMISOS.map((p) => (
                <tr key={p.modulo}>
                  <td className="actividad">{p.modulo}</td>
                  {p.permisos.map((x, i) => (
                    <td key={ROLES[i]}><span className={`permiso ${CLASE_PERMISO[x]}`}>{x === "—" ? <><span aria-hidden="true">—</span><span className="sr-only">Sin acceso</span></> : x}</span></td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ul className="leyenda leyenda-permisos">
          <li><span className="permiso permiso-total">Total</span> crear, editar, eliminar y configurar</li>
          <li><span className="permiso permiso-gestion">Gestión</span> crear y editar registros</li>
          <li><span className="permiso permiso-consulta">Consulta</span> solo lectura</li>
        </ul>
      </section>
    </>
  );
}
