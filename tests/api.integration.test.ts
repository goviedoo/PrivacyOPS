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

// Llama a los handlers directamente contra rat_test (ver vitest.config.ts).
const db = new PrismaClient();
const EMAIL = "api-test@rat.local";
const PASSWORD = "clave-test-123";
let cat = { finalidadId: 0, categoriaTitularId: 0, categoriaDatoMaxId: 0 };
let cookie = "";

const req = (url: string, method = "GET", body?: unknown, c = cookie) =>
  new Request(`http://localhost${url}`, {
    method,
    headers: { "content-type": "application/json", ...(c && { cookie: c }) },
    body: body === undefined ? undefined : typeof body === "string" ? body : JSON.stringify(body),
  });
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const sinCtx = { params: Promise.resolve({}) };
// Rutas sin params: Next exige el segundo argumento en el tipo, aquí va vacío.
const listar = (r: Request) => listarRoute(r, sinCtx);
const crear = (r: Request) => crearRoute(r, sinCtx);
const catalogos = (r: Request) => catalogosRoute(r, sinCtx);

const base = () => ({
  proceso: "Nómina",
  actividad: "Pago mensual",
  descripcion: "Liquidación de sueldos",
  areaPropietaria: "RRHH",
  ...cat,
  origenDatos: "TITULAR",
  medioInformacion: "CLAUSULA_CONTRACTUAL",
});
const completo = () => ({
  ...base(),
  fundamentoLicitud: "Art. 13 c",
  plazoConservacionConfirmado: "5 años",
  canalDerechos: "correo",
  evidenciaLicitud: "contrato firmado",
  validadoPorCargo: "DPO",
  fechaUltimaRevision: "2026-10-01",
});

const LICITUD_PRUEBA = {
  formaObtencion: "Formulario web", evidenciaRef: "EV-001", contratoRef: "Contrato v1",
  interesInvocado: "Seguridad", ponderacionRef: "PND-1", resultadoPonderacion: "Favorable",
  normaRef: "Ley 21.719 art. 13", causalArt16: "Art. 16 b", consentiente: "Padres", verificacionEdadMetodo: "Documento",
};
// Confirma la base sugerida vía API (la ruta exige la subtabla de la base).
async function confirmarBaseApi(id: string) {
  const sug = await (await detalle(req(`/api/v1/rat/${id}`), ctx(id))).json();
  return confirmarRoute(req(`/api/v1/rat/${id}/base-licitud`, "POST", { base: sug.sugerenciaBase.candidatos[0], licitud: LICITUD_PRUEBA }), ctx(id));
}
async function crearRatApi(body = base()) {
  const r = await crear(req("/api/v1/rat", "POST", body));
  return (await r.json()) as { id: string; estadoRegistro: string };
}

beforeAll(async () => {
  await db.usuario.upsert({
    where: { email: EMAIL },
    create: { email: EMAIL, nombre: "API test", passwordHash: await hash(PASSWORD, 10), rol: "ADMIN" },
    update: {},
  });
  const f = await db.catalogoFinalidad.upsert({
    where: { nombre: "Test finalidad" },
    create: { nombre: "Test finalidad", baseSugerida: "b", admiteExcepcionSensible: false, plazoSugerido: "p" },
    update: {},
  });
  const t = await db.catalogoCategoriaTitular.upsert({
    where: { nombre: "Test titular" },
    create: { nombre: "Test titular", vulnerable: false },
    update: {},
  });
  const d = await db.catalogoCategoriaDato.upsert({
    where: { nombre: "Test dato" },
    create: { nombre: "Test dato", tipo: "PERSONAL" },
    update: {},
  });
  cat = { finalidadId: f.id, categoriaTitularId: t.id, categoriaDatoMaxId: d.id };
  await db.catalogoFinalidadBase.deleteMany({ where: { finalidadId: f.id } });
  await db.catalogoFinalidadBase.create({ data: { finalidadId: f.id, base: "CONTRATO_PRECONTRACTUAL", orden: 1 } });
  const r = await login(req("/api/v1/auth/login", "POST", { email: EMAIL, password: PASSWORD }, ""));
  cookie = r.headers.get("set-cookie")!.split(";")[0];
});

beforeEach(async () => {
  await db.cambioEstado.deleteMany();
  await db.auditLog.deleteMany();
  await db.tercero.deleteMany();
  await db.rat.deleteMany();
});

afterAll(() => db.$disconnect());

describe("auth", () => {
  it("login correcto: 200 y cookie httpOnly", async () => {
    const r = await login(req("/api/v1/auth/login", "POST", { email: EMAIL, password: PASSWORD }, ""));
    expect(r.status).toBe(200);
    const sc = r.headers.get("set-cookie")!;
    expect(sc).toMatch(/^rat_session=/);
    expect(sc.toLowerCase()).toContain("httponly");
    expect(sc.toLowerCase()).toContain("samesite=lax");
  });

  it("login incorrecto: 401 sin cookie", async () => {
    const r = await login(req("/api/v1/auth/login", "POST", { email: EMAIL, password: "otra-clave" }, ""));
    expect(r.status).toBe(401);
    expect(r.headers.get("set-cookie")).toBeNull();
  });

  it("login con formato inválido: 422 indica el requisito por campo", async () => {
    const r = await login(req("/api/v1/auth/login", "POST", { email: "no-es-correo", password: "corta" }, ""));
    expect(r.status).toBe(422);
    const body = await r.json();
    expect(body.errors.email).toBeTruthy();
    expect(body.errors.password).toBeTruthy();
  });

  it("JSON inválido: 400", async () => {
    const r = await login(req("/api/v1/auth/login", "POST", "{no json", ""));
    expect(r.status).toBe(400);
  });

  it("logout limpia la cookie", async () => {
    const r = await logout();
    expect(r.status).toBe(200);
    expect(r.headers.get("set-cookie")).toMatch(/rat_session=;/);
  });

  it("rutas protegidas: 401 sin sesión y con cookie falsa", async () => {
    expect((await listar(req("/api/v1/rat", "GET", undefined, ""))).status).toBe(401);
    expect((await crear(req("/api/v1/rat", "POST", base(), ""))).status).toBe(401);
    expect((await catalogos(req("/api/v1/catalogos", "GET", undefined, "rat_session=basura"))).status).toBe(401);
    expect((await detalle(req("/api/v1/rat/RAT-001", "GET", undefined, ""), ctx("RAT-001"))).status).toBe(401);
  });
});

describe("RAT", () => {
  it("crear RAT: 201 en BORRADOR y audita CREAR", async () => {
    const r = await crear(req("/api/v1/rat", "POST", base()));
    expect(r.status).toBe(201);
    const rat = await r.json();
    expect(rat.estadoRegistro).toBe("BORRADOR");
    expect(rat.id).toMatch(/^RAT-\d{3}$/);
    const logs = await db.auditLog.findMany({ where: { entidadId: rat.id } });
    expect(logs.map((l) => l.accion)).toEqual(["CREAR"]);
  });

  it("crear sin JSON válido: 400; sin campos: 422 con errors", async () => {
    expect((await crear(req("/api/v1/rat", "POST", "{roto"))).status).toBe(400);
    const r = await crear(req("/api/v1/rat", "POST", {}));
    expect(r.status).toBe(422);
    expect((await r.json()).errors.proceso).toBe("Obligatorio");
  });

  it("EN_REVISION sin campos: 422 con errors por campo", async () => {
    const { id } = await crearRatApi();
    const r = await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "EN_REVISION" }), ctx(id));
    expect(r.status).toBe(422);
    const { errors } = await r.json();
    expect(Object.keys(errors)).toEqual(
      expect.arrayContaining(["fundamentoLicitud", "plazoConservacionConfirmado", "canalDerechos"]),
    );
  });

  it("transición inválida: 409", async () => {
    const { id } = await crearRatApi();
    expect((await confirmarBaseApi(id)).status).toBe(200);
    const r = await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "APROBADO" }), ctx(id));
    expect(r.status).toBe(409);
  });

  it("DESACTIVADO sin motivo: 422", async () => {
    const { id } = await crearRatApi(completo());
    expect((await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "EN_REVISION" }), ctx(id))).status).toBe(200);
    expect((await confirmarBaseApi(id)).status).toBe(200);
    expect((await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "APROBADO" }), ctx(id))).status).toBe(200);
    const r = await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "DESACTIVADO" }), ctx(id));
    expect(r.status).toBe(422);
    expect((await r.json()).errors.motivo).toBeTruthy();
    const ok = await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "DESACTIVADO", motivo: "Fin de servicio" }), ctx(id));
    expect(ok.status).toBe(200);
    expect((await ok.json()).estadoRegistro).toBe("DESACTIVADO");
  });

  it("editar APROBADO pasa a EN_REVISION y queda CambioEstado", async () => {
    const { id } = await crearRatApi(completo());
    await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "EN_REVISION" }), ctx(id));
    expect((await confirmarBaseApi(id)).status).toBe(200);
    await estado(req(`/api/v1/rat/${id}/estado`, "PATCH", { a: "APROBADO" }), ctx(id));

    const r = await editar(req(`/api/v1/rat/${id}`, "PUT", { ...completo(), descripcion: "Nueva" }), ctx(id));
    expect(r.status).toBe(200);
    expect((await r.json()).estadoRegistro).toBe("EN_REVISION");
    const cambios = await db.cambioEstado.findMany({ where: { ratId: id }, orderBy: { id: "asc" } });
    expect(cambios.map((c) => `${c.de}>${c.a}`)).toEqual(["BORRADOR>EN_REVISION", "EN_REVISION>APROBADO", "APROBADO>EN_REVISION"]);
  });

  it("GET lista con filtro y GET detalle; 404 si no existe", async () => {
    const { id } = await crearRatApi();
    const todos = await (await listar(req("/api/v1/rat", "GET"))).json();
    expect(todos).toHaveLength(1);
    const filtrada = await (await listar(req("/api/v1/rat?estadoRegistro=APROBADO", "GET"))).json();
    expect(filtrada).toHaveLength(0);
    expect((await listar(req("/api/v1/rat?estadoRegistro=X", "GET"))).status).toBe(422);
    expect((await detalle(req(`/api/v1/rat/${id}`, "GET"), ctx(id))).status).toBe(200);
    expect((await detalle(req("/api/v1/rat/RAT-999", "GET"), ctx("RAT-999"))).status).toBe(404);
  });

  it("catálogos con sesión: finalidades y enums", async () => {
    const body = await (await catalogos(req("/api/v1/catalogos", "GET"))).json();
    expect(body.finalidades.length).toBeGreaterThan(0);
    expect(body.enums.origenDatos).toContain("TITULAR");
  });
});
