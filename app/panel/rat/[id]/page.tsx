import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { sesionActual } from "@/lib/auth";
import { paginaDenegada, puede } from "@/modules/usuarios/permisos";
import { AccesoDenegado } from "../../_components/acceso-denegado";
import { cargarCatalogos } from "@/modules/rat/catalogos";
import { obtenerRat } from "@/modules/rat/service";
import { listarAcciones, listarEvaluaciones } from "@/modules/riesgos/service";
import { accionVencida } from "@/modules/riesgos/reglas";
import { FormularioRat } from "../_components/formulario-rat";
import { nombresCampos } from "../_components/pasos-rat";
import { ratParaCliente } from "../_components/rat-cliente";
import { EvaluacionRiesgo } from "../_components/evaluacion-riesgo";
import { PlanMitigacion } from "../_components/plan-mitigacion";

export default async function DetalleRat({ params }: { params: Promise<{ id: string }> }) {
  const sesion = await sesionActual();
  if (await paginaDenegada(sesion, "rat", "gestionar")) return <AccesoDenegado />;
  const { id } = await params;
  const [rat, catalogos] = await Promise.all([obtenerRat(prisma, id), cargarCatalogos(prisma)]);
  if (!rat) notFound();
  // HU-21 y HU-22: evaluación de riesgo y plan de mitigación, solo para quien gestiona "riesgos" (HU-05).
  const conRiesgos = puede(sesion!.rol, "riesgos", "gestionar");
  const [evaluaciones, acciones] = conRiesgos ? await Promise.all([listarEvaluaciones(prisma, id), listarAcciones(prisma, id)]) : [[], []];
  const hoy = new Date();
  return (
    <>
      <div className="cabecera-pagina">
        <div>
          <span className="sobretitulo"><Link href="/panel/rat">← Registro de tratamientos</Link> · {rat.tratamiento_id}</span>
          <h1>{rat.actividad_tratamiento}</h1>
        </div>
      </div>
      <FormularioRat catalogos={catalogos} rat={ratParaCliente(rat, nombresCampos(catalogos))} />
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
    </>
  );
}
