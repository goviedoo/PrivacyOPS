import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken } from "../src/lib/auth";
import { POST as crearRoute } from "../app/api/v1/arco/route";
import { PATCH as estadoRoute } from "../app/api/v1/arco/[id]/estado/route";
import { PATCH as responsableRoute } from "../app/api/v1/arco/[id]/responsable/route";
import { POST as busquedaRoute } from "../app/api/v1/arco/busqueda/route";
import { GET as activoRoute } from "../app/api/v1/arco/[id]/activo/route";
import { GET as dashboardRoute } from "../app/api/v1/dashboard/route";
import { listarOperativosAsignables, obtenerSolicitudArco } from "../src/modules/arco/consultas";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// Handlers llamados directamente contra rat_test (reconstruida por global-setup.ts).
const db = new PrismaClient();
const DPO = "USR-RESP-DPO";
const SUPER = "USR-RESP-SUP";
const OP1 = "USR-RESP-OP1";
const OP2 = "USR-RESP-OP2";
const INACTIVO = "USR-RESP-INACT";
const AUDITOR = "USR-RESP-AUD";
const USUARIOS = [
  { usuario_id: DPO, tipo_rol: "DPO", activo: true, nombre: "Delegado Protección" },
  { usuario_id: SUPER, tipo_rol: "SUPERADMIN", activo: true, nombre: "Super Admin" },
  { usuario_id: OP1, tipo_rol: "OPERATIVO", activo: true, nombre: "Operativo Uno" },
  { usuario_id: OP2, tipo_rol: "OPERATIVO", activo: true, nombre: "Operativo Dos" },
  { usuario_id: INACTIVO, tipo_rol: "OPERATIVO", activo: false, nombre: "Operativo Inactivo" },
  { usuario_id: AUDITOR, tipo_rol: "AUDITOR", activo: true, nombre: "Auditor" },
];
const MENSAJE_ASIGNADA = "Esta solicitud está asignada a otro responsable";

const body = () => ({
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez Soto",
  correo_titular: "ana@ejemplo.cl",
  soli_tipo: "Acceso",
  descripcion: "Quiero acceder a mis datos.",
  politica_aceptada: true,
});
const crearSolicitud = async () => {
  const r = await crearRoute(new Request("http://localhost/api/v1/arco", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body()),
  }));
  return (await r.json()).solicitud_arco_id as string;
};
const cookie = async (usuario: string) => `${COOKIE}=${await crearToken({ usuarioId: usuario, version: 0 })}`;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const pedido = (c: string, method: string, ruta: string, id: string, datos?: unknown) =>
  new Request(`http://localhost/api/v1/arco/${id}${ruta}`, {
    method,
    headers: { cookie: c, "content-type": "application/json" },
    ...(datos !== undefined && { body: JSON.stringify(datos) }),
  });
const asignar = async (c: string, id: string, responsable_id: unknown) =>
  responsableRoute(pedido(c, "PATCH", "/responsable", id, { responsable_id }), ctx(id));
const cambiar = async (c: string, id: string, a: string) => estadoRoute(pedido(c, "PATCH", "/estado", id, { a }), ctx(id));
const estadoDe = (id: string) => db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: id } });
// Mismo texto de acción en asignar y reasignar: se usa la fila más reciente.
const auditoriaDe = (accion: string) => db.auditoria.findFirst({ where: { accion }, orderBy: { fecha_hora: "desc" } });

beforeAll(async () => {
  for (const u of USUARIOS) {
    const datos = { tipo_rol: u.tipo_rol, activo: u.activo, nombre: u.nombre };
    await db.usuario_administrador.upsert({
      where: { correo_electronico: `${u.usuario_id.toLowerCase()}@rat.local` },
      create: { ...datos, usuario_id: u.usuario_id, correo_electronico: `${u.usuario_id.toLowerCase()}@rat.local`, password_hash: "x" },
      update: datos,
    });
  }
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  // HU-06: el titular debe estar cargado previamente en el sistema.
  await db.titulares.create({ data: { titulares_id: "TIT-RESP", rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" } });
});

afterAll(async () => {
  await vaciarAuditoriaDePrueba();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany({ where: { titulares_id: "TIT-RESP" } });
  await db.usuario_administrador.deleteMany({ where: { usuario_id: { startsWith: "USR-RESP-" } } });
  await db.$disconnect();
});

describe("API ARCO: responsable asignado por el DPO", () => {
  it("DPO asigna un operativo (200), el detalle lo muestra y queda auditado con valor anterior y nuevo", async () => {
    const id = await crearSolicitud();
    const r = await asignar(await cookie(DPO), id, OP1);
    expect(r.status).toBe(200);
    expect((await estadoDe(id)).responsable_id).toBe(OP1);
    expect((await obtenerSolicitudArco(db, id))?.responsable).toEqual({ usuario_id: OP1, nombre: "Operativo Uno" });

    const a = await auditoriaDe(`ASIGNAR_RESPONSABLE ${id}`);
    expect(a).toMatchObject({ usuario_id: DPO, entidad: "arco", entidad_id: id, valor_anterior: null, valor_nuevo: OP1 });
  });

  it("reasignar reemplaza al anterior y queda auditado con el responsable previo", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    expect((await asignar(await cookie(DPO), id, OP2)).status).toBe(200);
    expect((await estadoDe(id)).responsable_id).toBe(OP2);
    expect(await auditoriaDe(`ASIGNAR_RESPONSABLE ${id}`)).toMatchObject({ valor_anterior: OP1, valor_nuevo: OP2 });
  });

  it("quitar con null (200) limpia el responsable y queda auditado como QUITAR_RESPONSABLE", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    expect((await asignar(await cookie(DPO), id, null)).status).toBe(200);
    expect((await estadoDe(id)).responsable_id).toBeNull();
    expect(await auditoriaDe(`QUITAR_RESPONSABLE ${id}`)).toMatchObject({ entidad: "arco", valor_anterior: OP1, valor_nuevo: null });
  });

  it("SUPERADMIN también puede asignar (200)", async () => {
    const id = await crearSolicitud();
    expect((await asignar(await cookie(SUPER), id, OP1)).status).toBe(200);
  });

  it("AUDITOR no puede asignar (403) y OPERATIVO tampoco (409 de dominio)", async () => {
    const id = await crearSolicitud();
    expect((await asignar(await cookie(AUDITOR), id, OP1)).status).toBe(403);
    const r = await asignar(await cookie(OP1), id, OP1);
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe("Solo el DPO o un Superadministrador puede asignar responsables");
    expect((await estadoDe(id)).responsable_id).toBeNull();
  });

  it("responsable que no es operativo activo, o formato inválido, responde 422", async () => {
    const id = await crearSolicitud();
    const c = await cookie(DPO);
    for (const malo of [DPO, INACTIVO, "USR-NO-EXISTE", 5]) {
      const r = await asignar(c, id, malo);
      expect(r.status).toBe(422);
      expect((await r.json()).errors).toHaveProperty("responsable_id");
    }
    expect((await estadoDe(id)).responsable_id).toBeNull();
  });

  it("solicitud inexistente: 404; solicitud cerrada: 409 sin cambiar el responsable", async () => {
    expect((await asignar(await cookie(DPO), "NO-EXISTE", OP1)).status).toBe(404);
    const id = await crearSolicitud();
    await db.solicitud_arco.update({ where: { solicitud_arco_id: id }, data: { estado_arco_id: "CERRADA", justificativo: "Caso resuelto" } });
    expect((await asignar(await cookie(DPO), id, OP1)).status).toBe(409);
    expect((await estadoDe(id)).responsable_id).toBeNull();
  });

  it("listarOperativosAsignables incluye operativos activos y excluye inactivos, DPO y AUDITOR", async () => {
    const ids = (await listarOperativosAsignables(db)).map((u) => u.usuario_id);
    expect(ids).toEqual(expect.arrayContaining([OP1, OP2]));
    expect(ids).not.toContain(INACTIVO);
    expect(ids).not.toContain(DPO);
    expect(ids).not.toContain(AUDITOR);
  });
});

describe("API ARCO: reglas de evaluación con responsable", () => {
  it("OPERATIVO sin responsable o con otro asignado no cambia el estado (409); el asignado sí", async () => {
    const id = await crearSolicitud();
    const sinResponsable = await cambiar(await cookie(OP1), id, "EN_PROCESO");
    expect(sinResponsable.status).toBe(409);
    expect((await sinResponsable.json()).error).toBe("Esta solicitud aún no tiene responsable asignado");

    await asignar(await cookie(DPO), id, OP1);
    const estadoAjeno = await cambiar(await cookie(OP2), id, "EN_PROCESO");
    expect(estadoAjeno.status).toBe(409);
    expect((await estadoAjeno.json()).error).toBe(MENSAJE_ASIGNADA);

    expect((await cambiar(await cookie(OP1), id, "EN_PROCESO")).status).toBe(200);
    expect((await estadoDe(id)).estado_arco_id).toBe("EN_PROCESO");
  });

  it("DPO puede cambiar estado sin responsable y aunque la solicitud esté asignada a un operativo", async () => {
    const sinAsignar = await crearSolicitud();
    expect((await cambiar(await cookie(DPO), sinAsignar, "EN_PROCESO")).status).toBe(200);

    const asignada = await crearSolicitud();
    await asignar(await cookie(DPO), asignada, OP1);
    expect((await cambiar(await cookie(DPO), asignada, "EN_PROCESO")).status).toBe(200);
  });

  it("al reasignar, el operativo anterior ya no puede cambiar el estado (409)", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    await asignar(await cookie(DPO), id, OP2);
    const r = await cambiar(await cookie(OP1), id, "EN_PROCESO");
    expect(r.status).toBe(409);
    expect((await r.json()).error).toBe(MENSAJE_ASIGNADA);
  });
});

describe("visibilidad: un OPERATIVO solo ve sus solicitudes asignadas", () => {
  const buscar = async (c: string) =>
    (await (await (busquedaRoute as unknown as (r: Request) => Promise<Response>)(new Request("http://localhost/api/v1/arco/busqueda", {
      method: "POST",
      headers: { cookie: c, "content-type": "application/json" },
      body: JSON.stringify({}),
    }))).json()) as { items: { solicitud_arco_id: string }[]; total: number };
  const consultar = async (c: string, id: string) => activoRoute(pedido(c, "GET", "/activo", id), ctx(id));

  it("bandeja, consulta y dashboard se limitan a lo asignado; DPO y AUDITOR ven todo", async () => {
    const mia = await crearSolicitud();
    const ajena = await crearSolicitud();
    const libre = await crearSolicitud();
    expect((await asignar(await cookie(DPO), mia, OP1)).status).toBe(200);
    expect((await asignar(await cookie(DPO), ajena, OP2)).status).toBe(200);

    const op1 = await buscar(await cookie(OP1));
    expect(op1.items.map((s) => s.solicitud_arco_id)).toEqual([mia]);
    expect(op1.total).toBe(1);
    expect((await buscar(await cookie(DPO))).total).toBe(3);
    expect((await buscar(await cookie(AUDITOR))).total).toBe(3);

    expect((await consultar(await cookie(OP1), mia)).status).toBe(200);
    expect((await consultar(await cookie(OP1), ajena)).status).toBe(404);
    expect((await consultar(await cookie(OP1), libre)).status).toBe(404);
    expect((await consultar(await cookie(DPO), libre)).status).toBe(200);

    const dash = await (await (dashboardRoute as unknown as (r: Request) => Promise<Response>)(new Request("http://localhost/api/v1/dashboard", { headers: { cookie: await cookie(OP1) } }))).json();
    expect(dash.arco.pendientes).toBe(1);
  });
});
