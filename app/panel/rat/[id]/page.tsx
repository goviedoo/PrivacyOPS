import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { cargarCatalogos, nombresCatalogosRat } from "@/modules/rat/catalogos";
import { obtenerRat } from "@/modules/rat/service";
import { listarAcciones, listarEvaluaciones } from "@/modules/riesgos/service";
import { accionVencida } from "@/modules/riesgos/reglas";
import { FormularioRat } from "../_components/formulario-rat";
import { nombresCampos } from "../_components/pasos-rat";
import { ratParaCliente } from "../_components/rat-cliente";
import { EvaluacionRiesgo } from "../_components/evaluacion-riesgo";
import { PlanMitigacion } from "../_components/plan-mitigacion";
import { HistorialRat } from "../_components/historial-rat";
import { historialRat, LIMITE_HISTORIAL } from "@/modules/auditoria/historial";
import { BASES_CON_CONSENTIMIENTO, listarConsentimientosRat, listarEvidenciasTermino } from "@/modules/consentimiento/service";
import { ESTADO } from "@/modules/rat/dominios";
import { ConsentimientosRat } from "../_components/consentimientos-rat";

export default async function DetalleRat({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionActual();
  if (await paginaDenegada(sesion, "rat", "gestionar")) return <AccesoDenegado />;
  const { id } = await params;
  // HU-21 y HU-22: evaluación de riesgo y plan de mitigación, solo para quien gestiona "riesgos" (HU-05).
  const conRiesgos = puede(sesion!.rol, "riesgos", "gestionar");
  // Historial: filas de auditoría del RAT, solo para quien puede consultar la auditoría (hoy, los mismos roles).
  const conHistorial = puede(sesion!.rol, "auditoria", "consultar");
  // Todo en paralelo; los nombres del historial reutilizan los catálogos del formulario (solo leen áreas y bases).
  const pCatalogos = cargarCatalogos(prisma);
  const [rat, catalogos, evaluaciones, acciones, historial, nombresRat, consentimientos, evidencias] = await Promise.all([
    obtenerRat(prisma, id),
    pCatalogos,
    conRiesgos ? listarEvaluaciones(prisma, id) : [],
    conRiesgos ? listarAcciones(prisma, id) : [],
    conHistorial ? historialRat(prisma, id, { limite: LIMITE_HISTORIAL }) : [],
    conHistorial ? nombresCatalogosRat(prisma, pCatalogos) : {},
    listarConsentimientosRat(prisma, id),
    listarEvidenciasTermino(prisma, id),
  ]);
  if (!rat) notFound();
  const hoy = new Date();
  // Consentimientos: se muestran si la base es el consentimiento o si ya hay filas (de una base anterior, solo lectura).
  const conBaseConsentimiento = BASES_CON_CONSENTIMIENTO.includes(rat.cat_base_licitud_id);
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/rat">← Registro de tratamientos</Link> · {rat.tratamiento_id}</span>
          <h1>{rat.actividad_tratamiento}</h1>
        </div>
      </div>
      <FormularioRat
        catalogos={catalogos}
        rat={ratParaCliente(rat, nombresCampos(catalogos))}
        evidencias={evidencias && { ...evidencias, evidencias: evidencias.evidencias.map((e) => ({ ...e, fecha: e.fecha.toISOString() })) }}
      />
      {(conBaseConsentimiento || consentimientos.length > 0) && (
        <ConsentimientosRat
          ratId={id}
          habilitado={conBaseConsentimiento && rat.estado_registro !== ESTADO.DADO_DE_BAJA}
          terminoActual={evidencias?.actual.id ?? null}
          consentimientos={consentimientos.map((c) => ({
            ...c,
            fechaSolicitud: c.fechaSolicitud.toISOString(),
            fechaAceptado: c.fechaAceptado?.toISOString() ?? null,
            fechaRechazo: c.fechaRechazo?.toISOString() ?? null,
            fechaRevocacion: c.fechaRevocacion?.toISOString() ?? null,
          }))}
        />
      )}
      {conRiesgos && (
        <>
          <EvaluacionRiesgo
            ratId={id}
            evaluaciones={evaluaciones.map((e) => ({
              id: e.reg_eva_riesgo_id,
              fechaHora: e.fecha_hora.toISOString(),
              usuario: e.usuario_administrador.nombre || e.usuario_administrador.correo_electronico,
              probabilidad: e.probabilidad,
              impacto: e.impacto,
              inherente: e.nivel_sugerido,
              residual: e.nivel_asignado,
              eipd: e.eipd_referencia,
              controles: e.control_riesgo.map((c) => ({ tipo: c.tipo, descripcion: c.descripcion })),
            }))}
          />
          <PlanMitigacion
            ratId={id}
            conEvaluacion={evaluaciones.length > 0}
            acciones={acciones.map((a) => ({
              id: a.accion_mitigacion_id,
              descripcion: a.descripcion,
              responsable: a.responsable,
              fechaInicio: a.fecha_inicio.toISOString(),
              fechaTermino: a.fecha_termino.toISOString(),
              estado: a.estado,
              vencida: accionVencida(a, hoy),
            }))}
          />
        </>
      )}
      {conHistorial && <HistorialRat entradas={historial} limite={LIMITE_HISTORIAL} nombres={nombresRat} />}
    </>
  );
}
