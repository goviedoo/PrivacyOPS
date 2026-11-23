import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { finDiaSantiago, inicioDiaSantiago } from "@/lib/fecha";
import { leerPaginacion } from "@/lib/paginacion";
import { leerTexto } from "@/lib/query";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { ENTIDAD_POR_MODULO, ENTIDADES_AUDITADAS, type Modulo } from "@/modules/usuarios/matriz";
import { listarUsuarios } from "@/modules/usuarios/servicio";
import { listarAuditoria } from "@/modules/auditoria/consulta";
import { AccesoDenegado } from "../_components/acceso-denegado";
import { EstadoVacio } from "../_components/estado";
import { fechaHora } from "../_components/fecha";
import { ResultadoBadge } from "../_components/insignias";
import { NOMBRE_MODULO } from "../_components/etiquetas";
import { enUrlParams } from "../_components/params";

// Entidad guardada en auditoria.entidad → nombre del módulo que la escribe (matriz). "usuario" se muestra como "Cuentas y roles".
const ETIQUETA_ENTIDAD: Record<string, string> = Object.fromEntries(
  (ENTIDADES_AUDITADAS as readonly Modulo[]).map((m) => [ENTIDAD_POR_MODULO[m], NOMBRE_MODULO[m]]),
);

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

// HU-34: registro inmutable de operaciones críticas, solo lectura. Requiere auditoría · consultar.
export default async function Auditoria({ searchParams }: Props) {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "auditoria", "consultar"))) return <AccesoDenegado />;

  const sp = enUrlParams(await searchParams);
  const usuarioId = leerTexto(sp, "usuario_id", 30).valor;
  const moduloTexto = leerTexto(sp, "modulo").valor ?? "";
  const modulo = (ENTIDADES_AUDITADAS as readonly string[]).includes(moduloTexto) ? moduloTexto : undefined;
  const accion = leerTexto(sp, "accion", 60).valor;
  const desdeTexto = leerTexto(sp, "desde").valor ?? "";
  const hastaTexto = leerTexto(sp, "hasta").valor ?? "";
  const desdeFecha = inicioDiaSantiago(desdeTexto) ?? undefined;
  const hastaFecha = finDiaSantiago(hastaTexto) ?? undefined;
  const { page, pageSize } = leerPaginacion(sp);

  // El selector de usuarios muestra cuentas: solo si el rol puede consultarlas (HU-05). Si no, filtro por ID.
  const puedeCuentas = puede(sesion.rol, "cuentas", "consultar");
  const filtros = { desde: desdeFecha, hasta: hastaFecha, usuario_id: usuarioId, modulo, accion, pageSize };
  const [primera, usuarios] = await Promise.all([
    listarAuditoria(prisma, { ...filtros, page }),
    puedeCuentas ? listarUsuarios(prisma, {}) : Promise.resolve([]),
  ]);
  // Página fuera de rango (p. ej. la URL apunta más allá del final): se muestra la última página con datos.
  const auditoria = primera.items.length === 0 && primera.total > 0
    ? await listarAuditoria(prisma, { ...filtros, page: primera.paginas })
    : primera;
  const { items, total } = auditoria;

  const hayFiltros = Boolean(usuarioId || modulo || accion || desdeFecha || hastaFecha);

  // Enlace a otra página conservando los filtros.
  const enlace = (n: number) => {
    const p = new URLSearchParams();
    if (usuarioId) p.set("usuario_id", usuarioId);
    if (modulo) p.set("modulo", modulo);
    if (accion) p.set("accion", accion);
    if (desdeTexto) p.set("desde", desdeTexto);
    if (hastaTexto) p.set("hasta", hastaTexto);
    p.set("pageSize", String(auditoria.pageSize));
    p.set("page", String(n));
    return `/panel/auditoria?${p.toString()}`;
  };

  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo">Trazabilidad · Ley 21.719</span>
          <h1>Auditoría</h1>
          <p className="muted">Operaciones críticas registradas. Son inmutables: no se pueden editar ni eliminar desde la interfaz.</p>
        </div>
      </div>

      <section className="tarjeta tarjeta-tabla">
        <div className="cabecera-tarjeta">
          <div>
            <h2>Registro de operaciones críticas</h2>
            <p className="muted">Filtra por usuario, módulo, acción o rango de fechas. No se almacenan contraseñas ni tokens.</p>
          </div>
        </div>

        <form className="barra-filtros" method="get" action="/panel/auditoria" role="search">
          <div>
            <label htmlFor="usuario_id">{puedeCuentas ? "Usuario" : "ID de usuario"}</label>
            {puedeCuentas ? (
              <select id="usuario_id" name="usuario_id" defaultValue={usuarioId ?? ""}>
                <option value="">Todos los usuarios</option>
                {usuarios.map((u) => (
                  <option key={u.usuario_id} value={u.usuario_id}>{u.nombre}</option>
                ))}
              </select>
            ) : (
              <input id="usuario_id" name="usuario_id" type="text" defaultValue={usuarioId ?? ""} maxLength={30} placeholder="Ej.: USR-…" />
            )}
          </div>
          <div>
            <label htmlFor="modulo">Módulo</label>
            <select id="modulo" name="modulo" defaultValue={modulo ?? ""}>
              <option value="">Todos los módulos</option>
              {(ENTIDADES_AUDITADAS as readonly Modulo[]).map((m) => (
                <option key={m} value={m}>{NOMBRE_MODULO[m]}</option>
              ))}
            </select>
          </div>
          <div>
            <label htmlFor="accion">Acción (empieza por)</label>
            <input id="accion" name="accion" type="text" defaultValue={accion ?? ""} maxLength={60} placeholder="Ej.: INICIO_SESION" />
          </div>
          <div>
            <label htmlFor="desde">Desde</label>
            <input id="desde" name="desde" type="date" defaultValue={desdeTexto} />
          </div>
          <div>
            <label htmlFor="hasta">Hasta</label>
            <input id="hasta" name="hasta" type="date" defaultValue={hastaTexto} />
          </div>
          <input type="hidden" name="pageSize" value={auditoria.pageSize} />
          <button className="btn btn-primario" type="submit">Filtrar</button>
          {hayFiltros && <Link className="btn" href="/panel/auditoria">Limpiar filtros</Link>}
        </form>

        {total === 0 ? (
          <EstadoVacio icono="historial">
            {hayFiltros ? "No hay registros que coincidan con los filtros." : "Aún no hay operaciones registradas."}
          </EstadoVacio>
        ) : (
          <>
            <div className="tabla-scroll">
              <table className="tabla">
                <caption className="sr-only">Operaciones críticas registradas</caption>
                <thead>
                  <tr>
                    <th scope="col">Fecha y hora</th>
                    <th scope="col">Usuario</th>
                    <th scope="col">Acción</th>
                    <th scope="col">Entidad</th>
                    <th scope="col">ID entidad</th>
                    <th scope="col">Resultado</th>
                    <th scope="col">Origen</th>
                  </tr>
                </thead>
                <tbody>
                  {items.map((e) => (
                    <tr key={e.auditoria_id}>
                      <td>{fechaHora(e.fecha_hora)}</td>
                      <td>{e.usuario_nombre ?? e.usuario_id}</td>
                      <td className="actividad">{e.accion}</td>
                      <td>{e.entidad ? (ETIQUETA_ENTIDAD[e.entidad] ?? e.entidad) : "—"}</td>
                      <td className="id">{e.entidad_id ?? "—"}</td>
                      <td><ResultadoBadge resultado={e.resultado} /></td>
                      <td>{e.origen}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <nav className="paginacion" aria-label="Paginación de auditoría">
              <span className="muted">Mostrando {auditoria.desde}–{auditoria.hasta} de {total} registros</span>
              <div className="botones">
                {auditoria.anterior ? (
                  <Link className="btn" href={enlace(auditoria.anterior)}>‹ Anterior</Link>
                ) : (
                  <button type="button" className="btn" disabled>‹ Anterior</button>
                )}
                <span className="muted" aria-current="page">Página {auditoria.page} de {auditoria.paginas}</span>
                {auditoria.siguiente ? (
                  <Link className="btn" href={enlace(auditoria.siguiente)}>Siguiente ›</Link>
                ) : (
                  <button type="button" className="btn" disabled>Siguiente ›</button>
                )}
              </div>
            </nav>
          </>
        )}
      </section>
    </>
  );
}
