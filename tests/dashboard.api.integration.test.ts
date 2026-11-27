import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { GET as dashboardRoute } from "../app/api/v1/dashboard/route";
import { crearRat } from "../src/modules/rat/service";

// HU-33: dashboard por HTTP. Todos los roles consultan; los indicadores RAT solo para quien consulta RAT.
const db = new PrismaClient();
const SA = "UDB-SA";
const AUD = "UDB-AUD";
const OP = "UDB-OP";

const dashboard = dashboardRoute as unknown as (req: Request) => Promise<Response>;
const cookieDe = async (usuarioId: string) => `${COOKIE}=${await crearToken({ usuarioId, version: 0 })}`;
const pedido = (cookie?: string) => new Request("http://localhost/api/v1/dashboard", { headers: cookie ? { cookie } : {} });

beforeAll(async () => {
  const base = [
    { usuario_id: SA, correo_electronico: "udb-sa@rat.local", tipo_rol: "SUPERADMIN", nombre: "SA Dash" },
    { usuario_id: AUD, correo_electronico: "udb-aud@rat.local", tipo_rol: "AUDITOR", nombre: "AUD Dash" },
    { usuario_id: OP, correo_electronico: "udb-op@rat.local", tipo_rol: "OPERATIVO", nombre: "OP Dash" },
  ];
  for (const u of base) {
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...u, password_hash: "x", activo: true, version_sesion: 0 },
      update: { tipo_rol: u.tipo_rol, activo: true, version_sesion: 0 },
    });
  }
});

// Incidentes, riesgos y acciones propios del test (se borran antes y después).
async function vaciarIncidentesYRiesgos() {
  await db.evaluacion_incidente.deleteMany();
  await db.incidente_rat.deleteMany();
  await db.historial_incidente.deleteMany();
  await db.incidente_sys.deleteMany();
  await db.tratamiento.deleteMany(); // en cascada: evaluaciones de riesgo y acciones de mitigación
}

afterAll(async () => {
  await vaciarIncidentesYRiesgos();
  await db.$disconnect();
});

describe("GET /api/v1/dashboard (HU-33)", () => {
  it("401 sin sesión", async () => {
    expect((await dashboard(pedido())).status).toBe(401);
  });

  it("200 para OPERATIVO con la forma del contrato; RAT en ceros (sin permiso sobre RAT)", async () => {
    const r = await dashboard(pedido(await cookieDe(OP)));
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body).toHaveProperty("arco.pendientes");
    expect(body).toHaveProperty("arco.vencidas");
    expect(body).toHaveProperty("arco.por_vencer");
    expect(Array.isArray(body.alertas)).toBe(true);
    // HU-20: el bloque RAT incluye los vencimientos derivados; sin permiso sobre RAT, todo va en cero.
    expect(body.rat).toEqual({ total: 0, borradores: 0, en_revision: 0, aprobados: 0, por_vencer: 0, por_vencer_urgentes: 0, vencidos: 0 });
  });

  it("200 para AUDITOR y SUPERADMIN con indicadores RAT reales", async () => {
    const esperado = await db.tratamiento.count();
    for (const id of [AUD, SA]) {
      const body = await (await dashboard(pedido(await cookieDe(id)))).json();
      expect(body.rat.total).toBe(esperado);
    }
  });

  it("las alertas no incluyen datos personales del titular", async () => {
    const body = await (await dashboard(pedido(await cookieDe(AUD)))).json();
    for (const a of body.alertas) {
      expect(Object.keys(a).sort()).toEqual(["criticidad", "referencia", "tipo", "titulo"]);
    }
  });
});

describe("GET /api/v1/dashboard: incidentes y riesgos (HU-33)", () => {
  const DIA = 24 * 60 * 60 * 1000;
  const datosRat = {
    proceso: "Proceso", actividad_tratamiento: "Actividad", descripcion: "Descripción", area_propietaria: "Área dashboard",
    responsable_interno: "Responsable", cat_finalidad_id: "F01", finalidad_especifica: "Finalidad", cat_categoria_titular_id: "T02",
    categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Formulario", operaciones: "Registro",
    sistemas: "Sistema", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
    fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política",
    medio_informacion: "Cláusula contractual", canal_derechos: "correo",
  };

  async function ratConResidual(estado: string, residual: string, id: string) {
    const { tratamiento_id } = await crearRat(db, datosRat, AUD);
    await db.tratamiento.update({ where: { tratamiento_id }, data: { estado_registro: estado } });
    // La vigente es la más reciente: la antigua (Bajo) no cuenta.
    await db.registro_evaluacion_riesgo.create({
      data: { reg_eva_riesgo_id: `${id}-OLD`, tratamiento_id, usuario_id: AUD, fecha_hora: new Date(Date.now() - 10 * DIA), nivel_asignado: "Bajo" },
    });
    await db.registro_evaluacion_riesgo.create({ data: { reg_eva_riesgo_id: id, tratamiento_id, usuario_id: AUD, nivel_asignado: residual } });
    return tratamiento_id;
  }

  const incidente = (id: string, estado: string, severidad: string | null) =>
    db.incidente_sys.create({
      data: {
        incidente_sys_id: id, tipo: "Acceso no autorizado", origen: "Interno", fecha_hora: new Date(), descripcion: "d",
        sistemas_afectados: "ERP", alcance: "a", punto_contacto: "p", consecuencias: "c", medidas_inmediatas: "m",
        estado, severidad, usuario_id: AUD,
      },
    });

  beforeAll(async () => {
    await vaciarIncidentesYRiesgos();
    await incidente("INC-D1", "ABIERTO", "Crítico");
    await incidente("INC-D2", "EN_EVALUACION", "Medio");
    await incidente("INC-D3", "CERRADO", "Crítico");
    const critico = await ratConResidual("Validado", "Crítico", "EVA-D1");
    await ratConResidual("Validado", "Alto", "EVA-D2");
    await ratConResidual("Validado", "Medio", "EVA-D3");
    await ratConResidual("Borrador", "Crítico", "EVA-D4"); // no vigente
    const hoy = new Date();
    const dia = (d: number) => new Date(Date.UTC(hoy.getUTCFullYear(), hoy.getUTCMonth(), hoy.getUTCDate() + d));
    const accion = (id: string, estado: string, termino: Date) =>
      db.accion_mitigacion.create({
        data: { accion_mitigacion_id: id, reg_eva_riesgo_id: "EVA-D1", tratamiento_id: critico, descripcion: "Acción",
          responsable: "Resp", fecha_inicio: dia(-30), fecha_termino: termino, estado },
      });
    await accion("MIT-D1", "PENDIENTE", dia(-2)); // vencida
    await accion("MIT-D2", "COMPLETADO", dia(-2)); // completada: no vence
    await accion("MIT-D3", "EN_CURSO", dia(0)); // vence hoy: aún no vencida
  });

  it("AUDITOR: incidentes abiertos con críticos, riesgos críticos vigentes y alerta de acción vencida", async () => {
    const body = await (await dashboard(pedido(await cookieDe(AUD)))).json();
    expect(body.incidentes).toEqual({ abiertos: 2, criticos: 1 });
    expect(body.riesgos).toEqual({ criticos_vigentes: 2, acciones_vencidas: 1 });
    const acciones = body.alertas.filter((a: { tipo: string }) => a.tipo === "ACCION_VENCIDA");
    expect(acciones).toHaveLength(1);
    expect(acciones[0].referencia).toMatch(/^MIT-D1 · /);
    expect(acciones[0].criticidad).toBe("alta");
  });

  it("OPERATIVO: sin permiso sobre incidentes ni riesgos, en cero y sin alertas de acciones", async () => {
    const body = await (await dashboard(pedido(await cookieDe(OP)))).json();
    expect(body.incidentes).toEqual({ abiertos: 0, criticos: 0 });
    expect(body.riesgos).toEqual({ criticos_vigentes: 0, acciones_vencidas: 0 });
    expect(body.alertas.some((a: { tipo: string }) => a.tipo === "ACCION_VENCIDA")).toBe(false);
  });
});
