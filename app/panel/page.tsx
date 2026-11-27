import { CabeceraSeccion } from "./_components/cabecera-seccion";
import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { dashboardParaRol, obtenerDashboard } from "@/modules/dashboard/indicadores";
import { soloAsignadasA } from "@/modules/arco/busqueda";
import { umbralesArco, umbralesRat } from "@/lib/alertas-config";
import { Icono } from "../_components/iconos";
import { AccesoDenegado } from "./_components/acceso-denegado";
import { CriticidadBadge } from "./_components/insignias";
import { EstadoVacio } from "./_components/estado";
import { Indicador } from "./_components/indicador";
import { plural } from "./_components/texto";

// Destino de cada tipo de alerta. Solo se enlaza lo que tiene pantalla en el MVP.
// Las alertas ARCO abren la bandeja ya filtrada por ese plazo (HU-14 criterio 5).
const RUTA_ALERTA: Record<string, string> = {
  ARCO_VENCIDA: "/panel/arco?plazo=vencida",
  ARCO_POR_VENCER: "/panel/arco?plazo=por_vencer",
  ACCION_VENCIDA: "/panel/riesgos",
};

// HU-33: dashboard general para todos los roles con dashboard · consultar (Superadministrador, DPO, Auditor y Operativo).
export default async function Inicio() {
  const sesion = await sesionActual();
  if (!sesion || (await paginaDenegada(sesion, "dashboard", "consultar"))) return <AccesoDenegado />;

  // H1: los indicadores RAT solo llegan a quien puede consultar RAT (matriz). Superadministrador, DPO y Auditor sí; Operativo no.
  const puedeVerRat = puede(sesion.rol, "rat", "consultar");
  const puedeVerIncidentes = puede(sesion.rol, "incidentes", "consultar");
  const puedeVerRiesgos = puede(sesion.rol, "riesgos", "consultar");
  const ventanaArco = Math.max(...umbralesArco());
  // HU-20 criterio 2: ventana de aviso del RAT (umbral más amplio) y umbral más estricto (escalado).
  const ventanaRat = Math.max(...umbralesRat());
  const umbralUrgenteRat = Math.min(...umbralesRat());
  const d = dashboardParaRol(await obtenerDashboard(prisma, new Date(), undefined, puedeVerRiesgos, soloAsignadasA(sesion)), sesion.rol, puedeVerRat);
  const { rat } = d;
  const puedeNuevoRat = puede(sesion.rol, "rat", "gestionar");
  const puedeCrearUsuario = puede(sesion.rol, "cuentas", "gestionar");
  // El resto del total (Dado de baja) va en su propio tramo, para que la barra sume el total real.
  const otros = rat.total - rat.borradores - rat.en_revision - rat.aprobados;
  const estados = [
    { etiqueta: "Borradores", valor: rat.borradores, clase: "seg-borrador" },
    { etiqueta: "En revisión", valor: rat.en_revision, clase: "seg-revision" },
    { etiqueta: "Validados", valor: rat.aprobados, clase: "seg-validado" },
    ...(otros > 0 ? [{ etiqueta: "Dados de baja", valor: otros, clase: "seg-baja" }] : []),
  ];

  return (
    <>
      <CabeceraSeccion
        icono="inicio"
        titulo="Inicio"
        descripcion="Estado de solicitudes, tratamientos, incidentes y riesgos. Los datos se actualizan al recargar la página."
      />

      <div className="indicadores indicadores-seis">
        <Indicador href="/panel/arco" etiqueta="Solicitudes ARCO+ pendientes" valor={d.arco.pendientes} detalle={`${d.arco.por_vencer} por vencer (≤ ${ventanaArco} días)`} icono="bandeja" tono="info" />
        {puedeVerRat && <Indicador href="/panel/rat" etiqueta="RAT en revisión" valor={rat.en_revision} detalle={`de ${rat.total} registrados`} icono="documento" tono="info" />}
        {puedeVerIncidentes && <Indicador href="/panel/incidentes" etiqueta="Incidentes abiertos" valor={d.incidentes.abiertos} detalle={plural(d.incidentes.criticos, "crítico")} icono="alerta" tono={d.incidentes.criticos > 0 ? "peligro" : "info"} />}
        {puedeVerRiesgos && <Indicador href="/panel/riesgos" etiqueta="Riesgos críticos vigentes" valor={d.riesgos.criticos_vigentes} detalle={`Residual Alto o Crítico · ${plural(d.riesgos.acciones_vencidas, "acción vencida", "acciones vencidas")}`} icono="grafico" tono={d.riesgos.criticos_vigentes > 0 ? "peligro" : "info"} />}
        <Indicador href="/panel/arco?plazo=vencida" etiqueta="Solicitudes ARCO+ vencidas" valor={d.arco.vencidas} detalle="Plazo legal vencido" icono="alerta" tono="peligro" />
        <Indicador pronto etiqueta="Reportes pendientes de envío" icono="herramienta" />
      </div>

      <div className="inicio-cuerpo">
        <section className="tarjeta">
          <h2>Alertas prioritarias</h2>
          <p className="muted">Ordenadas por criticidad y fecha límite</p>
          <div className="bloque-tarjeta">
            {d.alertas.length === 0 ? (
              <EstadoVacio icono="check">No hay alertas prioritarias.</EstadoVacio>
            ) : (
              <ul className="lista-alertas">
                {d.alertas.map((a) => {
                  const ruta = RUTA_ALERTA[a.tipo];
                  // Clave estable: una solicitud no puede estar a la vez vencida y por vencer.
                  return (
                    <li key={`${a.tipo}:${a.referencia}`} className={a.criticidad === "alta" ? "alerta-alta" : "alerta-media"}>
                      <div>
                        {ruta ? <Link className="alerta-titulo" href={ruta}>{a.titulo}</Link> : <span className="alerta-titulo">{a.titulo}</span>}
                        <span className="alerta-detalle">{a.referencia}</span>
                      </div>
                      <CriticidadBadge criticidad={a.criticidad} />
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </section>

        <div>
          {puedeVerRat && (
            <section className="tarjeta">
              <h2>Estado de tratamientos</h2>
              <p className="muted">RAT registrados</p>
              <div className="bloque-tarjeta">
                {/* Una barra con un tramo por estado (proporción del total) y una leyenda con la cifra de cada uno. */}
                <div
                  className="barra-segmentada"
                  role="img"
                  aria-label={rat.total > 0 ? estados.map((e) => `${e.etiqueta}: ${e.valor}`).join(", ") : "Aún no hay RAT registrados"}
                >
                  {estados.filter((e) => e.valor > 0).map((e) => (
                    <span key={e.etiqueta} className={e.clase} style={{ flexGrow: e.valor }} title={`${e.etiqueta}: ${e.valor} de ${rat.total}`} />
                  ))}
                </div>
                <ul className="leyenda-estados">
                  {estados.map((e) => (
                    <li key={e.etiqueta} className={e.valor === 0 ? "en-cero" : undefined}>
                      <span className={`leyenda-punto ${e.clase}`} aria-hidden="true" />
                      <span>{e.etiqueta}</span>
                      <strong>{e.valor}</strong>
                      <small>{rat.total > 0 ? `${Math.round((e.valor / rat.total) * 100)}%` : "—"}</small>
                    </li>
                  ))}
                </ul>
                {/* HU-20: vencimientos derivados de la fecha de revisión (RAT Validados). No cambian el estado. */}
                <div className="estado-fila">
                  <div className="estado-cabecera">
                    <Link href="/panel/rat?vencimiento=por_vencer">Por vencer (≤ {ventanaRat} días)</Link>
                    <span>{rat.por_vencer}</span>
                  </div>
                  {umbralUrgenteRat < ventanaRat && rat.por_vencer_urgentes > 0 && (
                    <span className="badge badge-alerta">
                      {rat.por_vencer_urgentes} en ≤ {umbralUrgenteRat} días
                    </span>
                  )}
                </div>
                <div className="estado-fila">
                  <div className="estado-cabecera">
                    <Link href="/panel/rat?vencimiento=vencido">Vencidos</Link>
                    <span>{rat.vencidos}</span>
                  </div>
                </div>
              </div>
            </section>
          )}

          {(puedeNuevoRat || puedeCrearUsuario) && (
            <section className="tarjeta">
              <h2>Accesos rápidos</h2>
              <div className="accesos-rapidos">
                {puedeNuevoRat && <Link className="btn btn-primario btn-bloque" href="/panel/rat/nuevo"><Icono nombre="mas" /> Nuevo RAT</Link>}
                {puedeCrearUsuario && <Link className="btn btn-bloque" href="/panel/usuarios/nuevo"><Icono nombre="usuarios" /> Crear usuario</Link>}
              </div>
            </section>
          )}
        </div>
      </div>
    </>
  );
}
