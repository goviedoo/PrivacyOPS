import { PrismaClient } from "@prisma/client";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { COOKIE, crearToken, type Sesion } from "../src/lib/auth";
import { registrar } from "../src/lib/auditoria";
import { actualizarUsuario } from "../src/modules/usuarios/servicio";
import { POST as crearRoute } from "../app/api/v1/arco/route";
import { PATCH as responsableRoute } from "../app/api/v1/arco/[id]/responsable/route";
import { GET as auditoriaRoute } from "../app/api/v1/auditoria/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// Auditoría de la asignación de responsables ARCO+ (HU-34) contra rat_test. Prefijo USR-AR- para no chocar con otros tests.
const db = new PrismaClient();
const SA = "USR-AR-SA";
const DPO = "USR-AR-DPO";
const OP1 = "USR-AR-OP1";
const OP2 = "USR-AR-OP2";
const USUARIOS = [
  { usuario_id: SA, tipo_rol: "SUPERADMIN", nombre: "Super Auditoria AR" },
  { usuario_id: DPO, tipo_rol: "DPO", nombre: "DPO Auditoria AR" },
  { usuario_id: OP1, tipo_rol: "OPERATIVO", nombre: "Operativo Uno AR" },
  { usuario_id: OP2, tipo_rol: "OPERATIVO", nombre: "Operativo Dos AR" },
];
const actorSA: Sesion = { usuarioId: SA, rol: "SUPERADMIN", nombre: "Super Auditoria AR" };

const listar = auditoriaRoute as unknown as (req: Request) => Promise<Response>;
const cookie = async (usuario: string) => `${COOKIE}=${await crearToken({ usuarioId: usuario, version: 0 })}`;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const pedidoAuditoria = (query: string, c: string) => new Request(`http://localhost/api/v1/auditoria${query}`, { headers: { cookie: c } });
const asignar = async (c: string, id: string, responsable_id: string | null) =>
  responsableRoute(
    new Request(`http://localhost/api/v1/arco/${id}/responsable`, {
      method: "PATCH",
      headers: { cookie: c, "content-type": "application/json" },
      body: JSON.stringify({ responsable_id }),
    }),
    ctx(id),
  );
const crearSolicitud = async () => {
  const r = await crearRoute(
    new Request("http://localhost/api/v1/arco", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        rut: "12.345.678-5",
        nombre_completo: "Ana Pérez Soto",
        correo_titular: "ana@ejemplo.cl",
        soli_tipo: "Acceso",
        descripcion: "Quiero acceder a mis datos.",
        politica_aceptada: true,
      }),
    }),
  );
  return (await r.json()).solicitud_arco_id as string;
};

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany();
  // HU-06: el titular debe estar cargado previamente en el sistema.
  await db.titulares.create({ data: { titulares_id: "TIT-AUDRESP", rut: "12345678-5", nombre_completo: "Ana Pérez Soto", correo_titular: "ana@ejemplo.cl" } });
  for (const u of USUARIOS) {
    const datos = { tipo_rol: u.tipo_rol, activo: true, nombre: u.nombre };
    await db.usuario_administrador.upsert({
      where: { usuario_id: u.usuario_id },
      create: { ...datos, usuario_id: u.usuario_id, correo_electronico: `${u.usuario_id.toLowerCase()}@rat.local`, password_hash: "x" },
      update: datos,
    });
  }
});

afterAll(async () => {
  await vaciarAuditoriaDePrueba();
  await db.historial_solicitud_arco.deleteMany();
  await db.solicitud_arco.deleteMany();
  await db.titulares.deleteMany({ where: { titulares_id: "TIT-AUDRESP" } });
  await db.usuario_administrador.deleteMany({ where: { usuario_id: { startsWith: "USR-AR-" } } });
  await db.$disconnect();
});

describe("auditoría de responsables ARCO+", () => {
  it("la asignación y la reasignación aparecen en GET /api/v1/auditoria con el nombre del operativo y del anterior", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    await asignar(await cookie(DPO), id, OP2);

    const r = await listar(pedidoAuditoria("?modulo=arco", await cookie(SA)));
    expect(r.status).toBe(200);
    const { items } = await r.json();
    expect(items).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ accion: `ASIGNAR_RESPONSABLE ${id}`, usuario_nombre: "DPO Auditoria AR", responsable_anterior: null, responsable_nuevo: "Operativo Uno AR" }),
        expect.objectContaining({ accion: `ASIGNAR_RESPONSABLE ${id}`, usuario_nombre: "DPO Auditoria AR", responsable_anterior: "Operativo Uno AR", responsable_nuevo: "Operativo Dos AR" }),
      ]),
    );
  });

  it("filtrar por el operativo asignado devuelve la asignación, el quitado y sus propias acciones; no las de otro operativo", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    await asignar(await cookie(DPO), id, null);
    await registrar({ usuarioId: OP1, accion: "INICIO_SESION" });

    const porOp1 = await (await listar(pedidoAuditoria(`?usuario_id=${OP1}`, await cookie(SA)))).json();
    expect(porOp1.items.map((i: { accion: string }) => i.accion)).toEqual(
      expect.arrayContaining([`ASIGNAR_RESPONSABLE ${id}`, `QUITAR_RESPONSABLE ${id}`, "INICIO_SESION"]),
    );
    expect(porOp1.total).toBe(3);

    const porOp2 = await (await listar(pedidoAuditoria(`?usuario_id=${OP2}`, await cookie(SA)))).json();
    expect(porOp2.total).toBe(0);
  });

  it("desactivar al responsable limpia responsable_id, audita QUITAR_RESPONSABLE y no toca solicitudes cerradas", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP1);
    const cerrada = await crearSolicitud();
    await asignar(await cookie(DPO), cerrada, OP1);
    await db.solicitud_arco.update({ where: { solicitud_arco_id: cerrada }, data: { estado_arco_id: "CERRADA", justificativo: "Caso resuelto" } });

    await actualizarUsuario(db, OP1, { activo: false }, actorSA);

    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: id } })).responsable_id).toBeNull();
    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: cerrada } })).responsable_id).toBe(OP1);
    expect(await db.auditoria.findMany({ where: { accion: `QUITAR_RESPONSABLE ${id}` } })).toEqual([
      expect.objectContaining({ usuario_id: SA, entidad: "arco", entidad_id: id, valor_anterior: OP1, valor_nuevo: null }),
    ]);

    const porOp1 = await (await listar(pedidoAuditoria(`?usuario_id=${OP1}`, await cookie(SA)))).json();
    expect(porOp1.items.map((i: { accion: string }) => i.accion)).toContain(`QUITAR_RESPONSABLE ${id}`);
  });

  it("cambiar el rol de un operativo a otro rol también quita sus asignaciones no terminales", async () => {
    const id = await crearSolicitud();
    await asignar(await cookie(DPO), id, OP2);

    await actualizarUsuario(db, OP2, { tipo_rol: "AUDITOR" }, actorSA);

    expect((await db.solicitud_arco.findUniqueOrThrow({ where: { solicitud_arco_id: id } })).responsable_id).toBeNull();
    expect(await db.auditoria.count({ where: { accion: `QUITAR_RESPONSABLE ${id}`, valor_anterior: OP2 } })).toBe(1);
  });
});
