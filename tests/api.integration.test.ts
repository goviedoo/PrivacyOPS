import { hash } from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { POST as login } from "../app/api/v1/auth/login/route";
import { POST as logout } from "../app/api/v1/auth/logout/route";
import { GET as listarRoute, POST as crearRoute } from "../app/api/v1/rat/route";
import { GET as detalle, PUT as editar } from "../app/api/v1/rat/[id]/route";
import { PATCH as estado } from "../app/api/v1/rat/[id]/estado/route";
import { GET as catalogosRoute } from "../app/api/v1/catalogos/route";
import { DELETE as reabrirRoute, POST as confirmarRoute } from "../app/api/v1/rat/[id]/base-licitud/route";
import { vaciarAuditoriaDePrueba } from "./helpers/auditoria-prueba";

// Llama a los handlers directamente contra rat_test (reconstruida por global-setup.ts).
const db = new PrismaClient();
const CORREO = "api-test@rat.local";
const PASSWORD = "clave-test-123";
let cookie = "";

const req = (url: string, method = "GET", body?: unknown, c = cookie) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(c && { cookie: c }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const sinCtx = { params: Promise.resolve({}) };
// Los handlers envueltos por conSesion o sin params tienen firmas distintas: se llaman con una firma común.
type Handler = (...args: unknown[]) => Promise<Response>;
const call = (h: unknown) => h as Handler;

const base = () => ({
  proceso: "Nómina",
  actividad_tratamiento: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH",
  cat_finalidad_id: "F01",
  finalidad_especifica: "Pagar remuneraciones",
  cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01",
  origen_datos: "Titular directamente",
  mecanismo_obtencion: "Contrato",
  operaciones: "Registro",
  sistemas: "Sistema de nómina",
  intervienen_terceros: "No",
  transferencia_internacional: "No",
  plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal",
  medidas_seguridad: "Acceso por rol",
  evidencia_seguridad: "Política v2",
  medio_informacion: "Cláusula contractual",
  canal_derechos: "correo",
});

beforeAll(async () => {
  await db.usuario_administrador.upsert({
    where: { correo_electronico: CORREO },
    create: { usuario_id: "USR-API", correo_electronico: CORREO, tipo_rol: "AUDITOR", password_hash: await hash(PASSWORD, 4) },
    update: {},
  });
});

beforeEach(async () => {
  await vaciarAuditoriaDePrueba();
  await db.tratamiento.deleteMany();
  // El login con contraseña errónea de este archivo no debe dejar la cuenta con fallos acumulados.
  await db.usuario_administrador.update({ where: { correo_electronico: CORREO }, data: { intentos_fallidos: 0, bloqueado_hasta: null } });
});

afterAll(() => db.$disconnect());

describe("API v1 (handlers contra MySQL real)", () => {
  it("login: 422 con formato inválido, 401 con credenciales malas, cookie con credenciales buenas", async () => {
    expect((await call(login)(req("/api/v1/auth/login", "POST", { email: "no-es-correo", password: "corta" }, ""), sinCtx)).status).toBe(422);
    expect((await call(login)(req("/api/v1/auth/login", "POST", { email: CORREO, password: "clave-mala-123" }, ""), sinCtx)).status).toBe(401);

    const ok = await call(login)(req("/api/v1/auth/login", "POST", { email: CORREO, password: PASSWORD }, ""), sinCtx);
    expect(ok.status).toBe(200);
    const cuerpo = await ok.json();
    expect(cuerpo).toEqual({ id: "USR-API", email: CORREO, rol: "AUDITOR" });
    cookie = (ok.headers.get("set-cookie") ?? "").split(";")[0];
    expect(cookie).toMatch(/^rat_session=/);
  });

  it("sin sesión, los endpoints responden 401", async () => {
    expect((await call(listarRoute)(req("/api/v1/rat", "GET", undefined, ""), sinCtx)).status).toBe(401);
    expect((await call(crearRoute)(req("/api/v1/rat", "POST", base(), ""), sinCtx)).status).toBe(401);
  });

  it("crea, consulta, edita, cambia de estado y confirma la base", async () => {
    const creado = await call(crearRoute)(req("/api/v1/rat", "POST", base()), sinCtx);
    expect(creado.status).toBe(201);
    const { tratamiento_id: id } = await creado.json();
    expect(id).toBe("RAT-001");

    expect((await call(detalle)(req(`/api/v1/rat/${id}`), ctx(id))).status).toBe(200);
    expect((await call(editar)(req(`/api/v1/rat/${id}`, "PUT", { proceso: "Nómina 2" }), ctx(id))).status).toBe(200);

    const sinCampos = await call(estado)(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "En revisión (sin validar)" }), ctx(id));
    expect(sinCampos.status).toBe(422);
    expect((await sinCampos.json()).errors).toHaveProperty("fundamento_licitud");

    const sugerida = await call(detalle)(req(`/api/v1/rat/${id}`), ctx(id));
    const rat = await sugerida.json();
    expect(rat.sugerenciaBase.candidatos[0]).toBe("CONTRATO_PRECONTRACTUAL");

    const confirma = await call(confirmarRoute)(req(`/api/v1/rat/${id}/base-licitud`, "POST", { base: "CONTRATO_PRECONTRACTUAL", licitud: { contrato_ref: "Contrato" } }), ctx(id));
    expect(confirma.status).toBe(200);
    expect((await confirma.json()).estado_base_licitud).toBe("revisado");

    expect((await call(reabrirRoute)(req(`/api/v1/rat/${id}/base-licitud`, "DELETE"), ctx(id))).status).toBe(200);
  });

  it("el estado inválido y el id de catálogo inexistente devuelven 422", async () => {
    const creado = await call(crearRoute)(req("/api/v1/rat", "POST", base()), sinCtx);
    const { tratamiento_id: id } = await creado.json();
    const transicion = await call(estado)(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "Validado" }), ctx(id));
    expect(transicion.status).toBe(409);
    const catalogo = await call(crearRoute)(req("/api/v1/rat", "POST", { ...base(), cat_finalidad_id: "F99" }), sinCtx);
    expect(catalogo.status).toBe(422);
    expect((await call(listarRoute)(req("/api/v1/rat?estadoRegistro=Inventado"), sinCtx)).status).toBe(422);
  });

  it("catálogos: devuelve finalidades con sus bases ordenadas y los dominios", async () => {
    const res = await call(catalogosRoute)(req("/api/v1/catalogos"), sinCtx);
    expect(res.status).toBe(200);
    const cat = await res.json();
    expect(cat.finalidades).toHaveLength(22);
    const nomina = cat.finalidades.find((f: { cat_finalidad_id: string }) => f.cat_finalidad_id === "F01");
    expect(nomina.bases).toEqual(["CONTRATO_PRECONTRACTUAL", "OBLIGACION_LEGAL"]);
    expect(cat.enums.siNoPendienteTexto).toEqual(["Sí", "No", "Pendiente de informar"]);
  });

  it("logout borra la cookie", async () => {
    const res = await call(logout)(req("/api/v1/auth/logout", "POST"), sinCtx);
    expect(res.headers.get("set-cookie")).toMatch(/rat_session=;/);
  });
});
