// Pruebas de vulnerabilidades (OWASP Top 10 / ASVS) contra la instancia de pruebas (rat_test).
// Solo lectura de código; no modifica la app. Cada test documenta el comportamiento ESPERADO:
// un fallo indica un hallazgo confirmado (ver el informe). Credenciales desde tests/e2e/.env.e2e (no se imprimen).
import { randomBytes } from "node:crypto";
import { test, expect, request as pwRequest } from "@playwright/test";
import { jwtVerify, SignJWT } from "jose";
import { correo, crearCuentaDesechable, desbloquearCuentas, e2eEnv, IDS_COMPARTIDOS, loginUI, password, type Clave } from "../helpers";

const BASE = process.env.E2E_BASE_URL ?? "http://localhost:3100";

// Ningún test de este archivo deja una cuenta compartida bloqueada; los fallos de contraseña van a cuentas desechables.
test.afterAll(async () => {
  await desbloquearCuentas(IDS_COMPARTIDOS);
});

// IDs fijos de prepare-db.ts
const ID = { SUPERADMIN: "USR-E2E-SUP", AUDITOR: "USR-E2E-AUD", OPERATIVO: "USR-E2E-OPE", GESTIONADO: "USR-E2E-GES", REVOCABLE: "USR-E2E-REV", CAMBIOROL: "USR-E2E-CRL" };
const NO_EXISTE_USR = "USR-NO-EXISTE-0001";
const NO_EXISTE_RAT = "RAT-NOEXISTE";
const NO_EXISTE_ARCO = "SOL-NOEXISTE";
const ufecha = Date.now();
const JUEGO_RAT_VALIDO = {
  proceso: "Nómina", actividad_tratamiento: "Pago mensual", descripcion: "Liquidación de sueldos", area_propietaria: "RRHH",
  responsable_interno: "Jefe de RRHH", cat_finalidad_id: "F01", finalidad_especifica: "Pagar remuneraciones", cat_categoria_titular_id: "T02",
  categoria_dato_max_id: "D01", origen_datos: "Titular directamente", mecanismo_obtencion: "Contrato", operaciones: "Registro",
  sistemas: "Sistema de nómina", intervienen_terceros: "No", transferencia_internacional: "No", plazo_conservacion: "5 años",
  fundamento_plazo_eliminacion: "Plazo legal", medidas_seguridad: "Acceso por rol", evidencia_seguridad: "Política v2",
  medio_informacion: "Cláusula contractual", canal_derechos: "correo",
};
const FILTRAR_PATRON_SECRETO = /prisma|stack|node_modules|\.ts:\d+|SELECT |INSERT |UPDATE |usuario_administrador|solicitud_arco|tratamiento|Invalid `/i;

type Resp = { status: number; text: string; json: any; headers: Record<string, string>; setCookies: string[] };

// Cada llamada usa un contexto nuevo: sin cookies del cookie jar de Playwright (control total de la sesión).
async function req(
  metodo: string,
  ruta: string,
  opts: { cookie?: string; body?: unknown; raw?: string; headers?: Record<string, string> } = {},
): Promise<Resp> {
  const ctx = await pwRequest.newContext({ baseURL: BASE });
  try {
    const headers: Record<string, string> = { ...(opts.headers ?? {}) };
    if (opts.cookie) headers.cookie = opts.cookie;
    let data: string | undefined;
    if (opts.raw !== undefined) {
      data = opts.raw;
      headers["content-type"] ??= "application/json";
    } else if (opts.body !== undefined) {
      data = JSON.stringify(opts.body);
      headers["content-type"] = "application/json";
    }
    const r = await ctx.fetch(`${BASE}${ruta}`, { method: metodo, headers, data, failOnStatusCode: false, maxRedirects: 0 });
    const text = await r.text();
    let json: any = undefined;
    try {
      json = JSON.parse(text);
    } catch {
      /* no JSON */
    }
    const all = r.headersArray();
    return {
      status: r.status(),
      text,
      json,
      headers: Object.fromEntries(all.map((h) => [h.name.toLowerCase(), h.value])),
      setCookies: all.filter((h) => h.name.toLowerCase() === "set-cookie").map((h) => h.value),
    };
  } finally {
    await ctx.dispose();
  }
}

function cookieDe(setCookies: string[]): string | undefined {
  const c = setCookies.find((v) => v.startsWith("rat_session="));
  return c ? c.split(";")[0] : undefined;
}

async function login(email: string, pwd = password()) {
  return req("POST", "/api/v1/auth/login", { body: { email, password: pwd } });
}

async function sesionDeCorreo(email: string): Promise<string> {
  const r = await login(email);
  const c = cookieDe(r.setCookies);
  if (!c) throw new Error(`login de ${email} no devolvió cookie (estado ${r.status})`);
  return c;
}

async function sesionDe(clave: Clave): Promise<string> {
  return sesionDeCorreo(correo(clave));
}

const tokenDe = (cookie: string) => cookie.slice("rat_session=".length);
const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString("base64url");

// ---------------------------------------------------------------------------------------------

test.describe("1. AUTENTICACIÓN", () => {
  test("A1 credenciales inválidas: mismo mensaje y estado, sin enumerar cuentas", async () => {
    const malPass = "ClaveErronea-2026";
    const inexistente = `nadie.${ufecha}@test.local`;
    // Cuenta desechable para los fallos de contraseña; se desbloquea antes de cada fallo para no llegar al límite.
    // Coste 12 como las cuentas reales y el hash ficticio de auth.ts: con coste 4 el camino de cuenta existente es ~250 ms más rápido.
    const cuentaMala = await crearCuentaDesechable("OPERATIVO", "a1-clave", 12);
    const tiempos = { inexistente: [] as number[], passMala: [] as number[] };
    const rInex = await login(inexistente, malPass);
    const rMala = await login(cuentaMala.correo, malPass);
    for (let i = 0; i < 3; i++) {
      let t = Date.now();
      await login(inexistente, malPass);
      tiempos.inexistente.push(Date.now() - t);
      await desbloquearCuentas([cuentaMala.id]);
      t = Date.now();
      await login(cuentaMala.correo, malPass);
      tiempos.passMala.push(Date.now() - t);
    }
    console.log("[A1] tiempos ms", JSON.stringify(tiempos));
    expect(rInex.status).toBe(401);
    expect(rMala.status).toBe(401);
    expect(rInex.json).toEqual(rMala.json);
    expect(rInex.json?.error).toBe("Credenciales inválidas");
    const media = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
    expect(Math.abs(media(tiempos.inexistente) - media(tiempos.passMala))).toBeLessThan(300);
  });

  test("A2 cookie de sesión: HttpOnly, SameSite=Lax, Path=/, Max-Age de 8 h", async () => {
    const r = await login(correo("SUPERADMIN"));
    expect(r.status).toBe(200);
    const sc = r.setCookies.find((v) => v.startsWith("rat_session="));
    expect(sc, "Set-Cookie rat_session").toBeTruthy();
    expect(sc).toMatch(/HttpOnly/i);
    expect(sc).toMatch(/SameSite=Lax/i);
    expect(sc).toMatch(/Path=\//);
    expect(sc).toMatch(/Max-Age=28800/);
    // Secure: solo con NODE_ENV=production (entorno dev: no se exige). Se registra para el informe.
    console.log("[A2] Secure presente:", /;\s*Secure/i.test(sc!));
  });

  test("A3 token con alg none rechazado", async () => {
    const now = Math.floor(Date.now() / 1000);
    for (const alg of ["none", "None", "NONE"]) {
      const t = `${b64({ alg, typ: "JWT" })}.${b64({ sub: ID.SUPERADMIN, version: 0, iat: now, exp: now + 3600 })}.`;
      const r = await req("GET", "/api/v1/catalogos", { cookie: `rat_session=${t}` });
      expect(r.status, `alg ${alg}`).toBe(401);
    }
  });

  test("A4 firma alterada rechazada (y el token íntegro sí funciona: control)", async () => {
    const cookie = await sesionDe("OPERATIVO");
    const [h, p, s] = tokenDe(cookie).split(".");
    const ok = await req("GET", "/api/v1/dashboard", { cookie });
    expect(ok.status, "control con token íntegro").toBe(200);
    // Se altera un carácter del medio: el último de base64url solo lleva bits de relleno y cambiarlo
    // puede dejar la firma decodificada igual (falso positivo).
    const mitad = Math.floor(s.length / 2);
    const cambio = s[mitad] === "A" ? "B" : "A";
    const alterada = `${h}.${p}.${s.slice(0, mitad)}${cambio}${s.slice(mitad + 1)}`;
    const r = await req("GET", "/api/v1/dashboard", { cookie: `rat_session=${alterada}` });
    expect(r.status).toBe(401);
  });

  test("A5 sub de otro usuario con la firma original rechazado; firma con otro secreto rechazada", async () => {
    const cookie = await sesionDe("OPERATIVO");
    const [h, p, s] = tokenDe(cookie).split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    const suplantado = `${h}.${b64({ ...payload, sub: ID.SUPERADMIN })}.${s}`;
    expect((await req("GET", "/api/v1/usuarios", { cookie: `rat_session=${suplantado}` })).status).toBe(401);

    const falso = await new SignJWT({ version: payload.version })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(ID.SUPERADMIN)
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(new TextEncoder().encode("secreto-distinto-de-prueba-0123456789"));
    expect((await req("GET", "/api/v1/usuarios", { cookie: `rat_session=${falso}` })).status).toBe(401);
  });

  test("A6 token caducado rechazado", async () => {
    const cookie = await sesionDe("OPERATIVO");
    const payload = (await jwtVerify(tokenDe(cookie), new TextEncoder().encode(e2eEnv().SESSION_SECRET), { algorithms: ["HS256"] })).payload;
    const pasado = Math.floor(Date.now() / 1000) - 3600;
    const caducado = await new SignJWT({ version: payload.version as number })
      .setProtectedHeader({ alg: "HS256" })
      .setSubject(ID.OPERATIVO)
      .setIssuedAt(pasado - 60)
      .setExpirationTime(pasado)
      .sign(new TextEncoder().encode(e2eEnv().SESSION_SECRET));
    expect((await req("GET", "/api/v1/catalogos", { cookie: `rat_session=${caducado}` })).status).toBe(401);
  });

  test("A7 usuario desactivado: su sesión deja de valer al instante y no puede entrar", async () => {
    // Cuenta propia de este test (correo único): REVOCABLE la desactiva permisos.spec y no la reactiva,
    // así que no puede usarse aquí sin depender del orden de los specs.
    const cookieSup = await sesionDe("SUPERADMIN");
    const correoPropio = `a7.${Date.now()}.${randomBytes(4).toString("hex")}@test.local`;
    const claveA7 = "ClaveSegura-2026";
    const alta = await req("POST", "/api/v1/usuarios", {
      cookie: cookieSup,
      body: { nombre: "Cuenta A7 desactivable", correo_electronico: correoPropio, tipo_rol: "OPERATIVO", password: claveA7, password_confirmacion: claveA7 },
    });
    expect(alta.status, "alta de cuenta propia del test").toBe(201);
    const idPropio = alta.json.usuario_id as string;

    const inicio = await login(correoPropio, claveA7);
    const cookieA7 = cookieDe(inicio.setCookies);
    expect(cookieA7, "login de cuenta propia").toBeTruthy();
    expect((await req("GET", "/api/v1/catalogos", { cookie: cookieA7! })).status).toBe(200);

    const off = await req("PATCH", `/api/v1/usuarios/${idPropio}`, { cookie: cookieSup, body: { activo: false } });
    expect(off.status).toBe(200);
    expect((await req("GET", "/api/v1/catalogos", { cookie: cookieA7! })).status, "sesión previa").toBe(401);
    const re = await login(correoPropio, claveA7);
    expect(re.status, "login de cuenta inactiva").toBe(401);
    expect(re.json?.error).toBe("Credenciales inválidas");
  });

  test("A8 logout invalida el token previo (y el resto de sesiones de la cuenta)", async () => {
    const t1 = await sesionDe("GESTIONADO");
    const t2 = await sesionDe("GESTIONADO");
    expect((await req("GET", "/api/v1/catalogos", { cookie: t1 })).status).toBe(200);
    const out = await req("POST", "/api/v1/auth/logout", { cookie: t2 });
    expect(out.status).toBe(200);
    expect((await req("GET", "/api/v1/catalogos", { cookie: t2 })).status, "token usado al cerrar").toBe(401);
    expect((await req("GET", "/api/v1/catalogos", { cookie: t1 })).status, "token previo").toBe(401);
  });

  test("A9 sin sesión en la URL, en localStorage ni en sessionStorage (UI)", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      expect(page.url()).not.toMatch(/rat_session|token|eyJ/);
      const almacen = await page.evaluate(() => JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }));
      expect(almacen).not.toMatch(/eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\./);
      const c = (await ctx.cookies()).find((x) => x.name === "rat_session");
      expect(c?.httpOnly).toBe(true);
    } finally {
      await ctx.close();
    }
  });

  test("A10 el token no se acepta en query string ni como Bearer", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    const t = tokenDe(cookie);
    expect((await req("GET", `/api/v1/catalogos?rat_session=${t}`)).status).toBe(401);
    expect((await req("GET", "/api/v1/catalogos", { headers: { authorization: `Bearer ${t}` } })).status).toBe(401);
  });
});

// ---------------------------------------------------------------------------------------------
type Caso = { nombre: string; m: string; p: string; body?: unknown };
const RUTAS_PROTEGIDAS: Caso[] = [
  { nombre: "usuarios GET", m: "GET", p: "/api/v1/usuarios" },
  { nombre: "usuarios POST", m: "POST", p: "/api/v1/usuarios", body: {} },
  { nombre: "usuarios/[id] GET", m: "GET", p: `/api/v1/usuarios/${NO_EXISTE_USR}` },
  { nombre: "usuarios/[id] PATCH", m: "PATCH", p: `/api/v1/usuarios/${NO_EXISTE_USR}`, body: { nombre: "X" } },
  { nombre: "auditoria GET", m: "GET", p: "/api/v1/auditoria" },
  { nombre: "dashboard GET", m: "GET", p: "/api/v1/dashboard" },
  { nombre: "rat GET", m: "GET", p: "/api/v1/rat" },
  { nombre: "rat POST", m: "POST", p: "/api/v1/rat", body: {} },
  { nombre: "rat/[id] GET", m: "GET", p: `/api/v1/rat/${NO_EXISTE_RAT}` },
  { nombre: "rat/[id] PUT", m: "PUT", p: `/api/v1/rat/${NO_EXISTE_RAT}`, body: {} },
  { nombre: "rat/[id]/estado PATCH", m: "PATCH", p: `/api/v1/rat/${NO_EXISTE_RAT}/estado`, body: { a: 1 } },
  { nombre: "rat/[id]/base-licitud POST", m: "POST", p: `/api/v1/rat/${NO_EXISTE_RAT}/base-licitud`, body: {} },
  { nombre: "rat/[id]/base-licitud DELETE", m: "DELETE", p: `/api/v1/rat/${NO_EXISTE_RAT}/base-licitud` },
  { nombre: "arco/[id]/activo GET", m: "GET", p: `/api/v1/arco/${NO_EXISTE_ARCO}/activo` },
  { nombre: "arco/[id]/estado PATCH", m: "PATCH", p: `/api/v1/arco/${NO_EXISTE_ARCO}/estado`, body: { a: 1 } },
  { nombre: "catalogos GET", m: "GET", p: "/api/v1/catalogos" },
];

// Matriz HU-05 (src/modules/usuarios/matriz.ts). Para evitar mutaciones, los casos permitidos usan ids inexistentes
// (esperamos 404/422, nunca 401/403).
const DENEGADO_OPERATIVO = ["usuarios", "auditoria", "rat"];
const DENEGADO_AUDITOR = ["usuarios", "arco/[id]/estado"];
const esDe = (nombre: string, grupos: string[]) => grupos.some((g) => nombre.startsWith(g));

test.describe("2. CONTROL DE ACCESO", () => {
  test("B1 sin sesión: todos los endpoints protegidos responden 401", async () => {
    const fallos: string[] = [];
    for (const c of RUTAS_PROTEGIDAS) {
      const r = await req(c.m, c.p, { body: c.body });
      if (r.status !== 401) fallos.push(`${c.m} ${c.nombre} -> ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });

  test("B2 OPERATIVO: 403 donde la matriz lo deniega, sin 500", async () => {
    const cookie = await sesionDe("OPERATIVO");
    const fallos: string[] = [];
    for (const c of RUTAS_PROTEGIDAS) {
      const r = await req(c.m, c.p, { cookie, body: c.body });
      const denegado = esDe(c.nombre, DENEGADO_OPERATIVO) || c.nombre.startsWith("usuarios");
      if (r.status >= 500) fallos.push(`${c.nombre} -> ${r.status} (500)`);
      if (denegado && r.status !== 403) fallos.push(`${c.nombre} debería 403 y dio ${r.status}`);
      if (!denegado && (r.status === 401 || r.status === 403)) fallos.push(`${c.nombre} debería permitirse y dio ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });

  test("B3 AUDITOR: 403 donde la matriz lo deniega, sin 500", async () => {
    const cookie = await sesionDe("AUDITOR");
    const fallos: string[] = [];
    for (const c of RUTAS_PROTEGIDAS) {
      const r = await req(c.m, c.p, { cookie, body: c.body });
      const denegado = esDe(c.nombre, DENEGADO_AUDITOR);
      if (r.status >= 500) fallos.push(`${c.nombre} -> ${r.status} (500)`);
      if (denegado && r.status !== 403) fallos.push(`${c.nombre} debería 403 y dio ${r.status}`);
      if (!denegado && (r.status === 401 || r.status === 403)) fallos.push(`${c.nombre} debería permitirse y dio ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });

  test("B4 SUPERADMIN: ningún endpoint devuelve 401/403/500 con ids inexistentes", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    const fallos: string[] = [];
    for (const c of RUTAS_PROTEGIDAS) {
      const r = await req(c.m, c.p, { cookie, body: c.body });
      if (r.status === 401 || r.status === 403 || r.status >= 500) fallos.push(`${c.nombre} -> ${r.status}`);
    }
    expect(fallos).toEqual([]);
  });

  test("B5 OPERATIVO no puede cambiarse el rol (PATCH propio y POST de alta)", async () => {
    const cookie = await sesionDe("OPERATIVO");
    const propio = await req("PATCH", `/api/v1/usuarios/${ID.OPERATIVO}`, { cookie, body: { tipo_rol: "SUPERADMIN" } });
    expect(propio.status).toBe(403);
    const sup = await sesionDe("SUPERADMIN");
    const vista = await req("GET", `/api/v1/usuarios/${ID.OPERATIVO}`, { cookie: sup });
    expect(vista.json?.tipo_rol).toBe("OPERATIVO");
    const alta = await req("POST", "/api/v1/usuarios", {
      cookie,
      body: { nombre: "Escalada", correo_electronico: `esc.${ufecha}@test.local`, tipo_rol: "AUDITOR", password: "ClaveSegura-2026", password_confirmacion: "ClaveSegura-2026" },
    });
    expect(alta.status).toBe(403);
  });

  test("B6 SUPERADMIN no asigna SUPERADMIN ni degrada a sí mismo", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const a = await req("PATCH", `/api/v1/usuarios/${ID.CAMBIOROL}`, { cookie: sup, body: { tipo_rol: "SUPERADMIN" } });
    expect(a.status, "asignar SUPERADMIN").toBe(422);
    const b = await req("PATCH", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup, body: { tipo_rol: "AUDITOR" } });
    expect(b.status, "degradarse").not.toBe(200);
    const vista = await req("GET", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup });
    expect(vista.json?.tipo_rol).toBe("SUPERADMIN");
  });

  test("B7 IDOR: el id de otra cuenta no revela datos a un OPERATIVO", async () => {
    const cookie = await sesionDe("OPERATIVO");
    expect((await req("GET", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie })).status).toBe(403);
    expect((await req("GET", `/api/v1/usuarios/${ID.GESTIONADO}`, { cookie })).status).toBe(403);
  });
});

test.describe("2b. MASS ASSIGNMENT", () => {
  test("M1 PATCH /usuarios/[id] ignora version_sesion, usuario_id, password_hash y no altera el resto", async () => {
    const tokenCRL = await sesionDe("CAMBIOROL");
    const sup = await sesionDe("SUPERADMIN");
    const antes = await req("GET", `/api/v1/usuarios/${ID.CAMBIOROL}`, { cookie: sup });
    const r = await req("PATCH", `/api/v1/usuarios/${ID.CAMBIOROL}`, {
      cookie: sup,
      body: {
        nombre: antes.json.nombre,
        version_sesion: 999,
        usuario_id: "USR-HACK-0001",
        password_hash: "$2b$12$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
        activo: true,
      },
    });
    expect(r.status, "PATCH con campos extra").toBe(200);
    expect(r.json.usuario_id).toBe(ID.CAMBIOROL);
    expect(r.text).not.toMatch(/password_hash|version_sesion/);
    expect((await req("GET", "/api/v1/usuarios/USR-HACK-0001", { cookie: sup })).status).toBe(404);
    expect((await req("GET", "/api/v1/catalogos", { cookie: tokenCRL })).status, "token previo sigue válido (version intacta)").toBe(200);
    expect((await login(correo("CAMBIOROL"))).status, "contraseña intacta").toBe(200);
  });

  test("M2 POST /usuarios ignora usuario_id, activo, version_sesion y password_hash", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const r = await req("POST", "/api/v1/usuarios", {
      cookie: sup,
      body: {
        nombre: "Alta Masiva",
        correo_electronico: `masiva.${ufecha}@test.local`,
        tipo_rol: "AUDITOR",
        password: "ClaveSegura-2026",
        password_confirmacion: "ClaveSegura-2026",
        usuario_id: ID.SUPERADMIN,
        activo: false,
        version_sesion: 5,
        password_hash: "x",
      },
    });
    expect(r.status).toBe(201);
    expect(r.json.usuario_id).not.toBe(ID.SUPERADMIN);
    expect(r.json.activo).toBe(true);
    expect(r.text).not.toMatch(/password_hash|version_sesion/);
  });

  test("M3 tipos incorrectos en PATCH (activo como texto) -> 422, no se aplica", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const r = await req("PATCH", `/api/v1/usuarios/${ID.CAMBIOROL}`, { cookie: sup, body: { activo: "false" } });
    expect(r.status).toBe(422);
    expect((await req("GET", `/api/v1/usuarios/${ID.CAMBIOROL}`, { cookie: sup })).json?.activo).toBe(true);
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("3. INYECCIÓN", () => {
  const SQLI = ["' OR 1=1 --", "' OR '1'='1", "\\", "%", "_", "a'; DROP TABLE usuario_administrador; --"];

  test("I1 SQL en q de usuarios: literal, sin 500 y sin filas de más", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    const total = (await req("GET", "/api/v1/usuarios", { cookie })).json.items.length;
    for (const q of SQLI) {
      const r = await req("GET", `/api/v1/usuarios?q=${encodeURIComponent(q)}`, { cookie });
      expect(r.status, `q=${q}`).toBe(200);
    }
    expect((await req("GET", "/api/v1/usuarios", { cookie })).json.items.length).toBe(total);
  });

  test("I1b comodines LIKE en q de usuarios: % y _ se tratan como literal (0 coincidencias)", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    for (const q of ["%", "_", "' OR '1'='1"]) {
      const r = await req("GET", `/api/v1/usuarios?q=${encodeURIComponent(q)}`, { cookie });
      expect(r.json.items.length, `q=${q}`).toBe(0);
    }
  });

  test("I2 SQL en accion/usuario_id de auditoría: literal, sin 500", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    for (const q of SQLI) {
      const a = await req("GET", `/api/v1/auditoria?accion=${encodeURIComponent(q)}`, { cookie });
      expect(a.status, `accion=${q}`).toBe(200);
      const u = await req("GET", `/api/v1/auditoria?usuario_id=${encodeURIComponent(q)}`, { cookie });
      // Más de 30 caracteres -> 422 (límite de leerTexto); con menos, debe ser literal y sin coincidencias.
      expect([200, 422], `usuario_id=${q}`).toContain(u.status);
      if (u.status === 200) expect(u.json.items.length, `usuario_id=${q} sin coincidencias`).toBe(0);
    }
    const comodin = await req("GET", `/api/v1/auditoria?accion=${encodeURIComponent("%")}`, { cookie });
    expect(comodin.json.items.length, "accion=% no debe actuar como comodín").toBe(0);
  });

  test("I3 SQL en parámetros de ruta: 404 sin error interno", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    const rutas = [
      `/api/v1/usuarios/${encodeURIComponent("' OR 1=1 --")}`,
      `/api/v1/rat/${encodeURIComponent("RAT-001' OR 1=1 --")}`,
      `/api/v1/rat/${encodeURIComponent("RAT-001' OR 1=1 --")}/estado`,
      `/api/v1/arco/${encodeURIComponent("x' OR 1=1 --")}/activo`,
    ];
    for (const ruta of rutas) {
      const m = ruta.endsWith("/estado") ? "PATCH" : "GET";
      const r = await req(m, ruta, { cookie, body: m === "PATCH" ? { a: 1 } : undefined });
      expect(r.status, ruta).toBeLessThan(500);
      expect(r.status, ruta).not.toBe(200);
    }
  });

  test("I4 SQL en el cuerpo JSON (nombre) se guarda literal, sin 500; tipos objeto -> 422", async () => {
    const cookie = await sesionDe("SUPERADMIN");
    const r = await req("PATCH", `/api/v1/usuarios/${NO_EXISTE_USR}`, { cookie, body: { nombre: "' OR 1=1 --" } });
    expect(r.status).toBe(404);
    const t = await req("PATCH", `/api/v1/usuarios/${NO_EXISTE_USR}`, { cookie, body: { tipo_rol: { $ne: null } } });
    expect(t.status).toBe(422);
    const t2 = await req("POST", "/api/v1/auth/login", { body: { email: { $ne: "" }, password: "ClaveErronea-2026" } });
    expect(t2.status).toBe(422);
  });

  test("I5 XSS almacenado en nombre de usuario: no ejecuta, se muestra como texto", async ({ browser }) => {
    const sup = await sesionDe("SUPERADMIN");
    const marca = `xss${ufecha}`;
    const carga = `<img src=x onerror="window.__xss_usr=1">${marca}`;
    const r = await req("POST", "/api/v1/usuarios", {
      cookie: sup,
      body: { nombre: carga, correo_electronico: `${marca}@test.local`, tipo_rol: "AUDITOR", password: "ClaveSegura-2026", password_confirmacion: "ClaveSegura-2026" },
    });
    expect(r.status, "alta con carga XSS").toBe(201);
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      await page.goto(`/panel/usuarios?q=${marca}`);
      await page.waitForTimeout(1500);
      await expect(page.getByText(marca).first()).toBeVisible();
      expect(await page.evaluate(() => (window as any).__xss_usr)).toBeUndefined();
      expect(await page.locator('img[src="x"]').count()).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test("I6 XSS en correo (rechazado por validación) y XSS reflejado en q de la UI", async ({ browser }) => {
    const sup = await sesionDe("SUPERADMIN");
    const r = await req("POST", "/api/v1/usuarios", {
      cookie: sup,
      body: { nombre: "Prueba", correo_electronico: `"><img src=x onerror=window.__xss_mail=1>@test.local`, tipo_rol: "AUDITOR", password: "ClaveSegura-2026", password_confirmacion: "ClaveSegura-2026" },
    });
    expect(r.status, "correo con HTML").toBe(422);
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      await page.goto(`/panel/usuarios?q=${encodeURIComponent('<img src=x onerror="window.__xss_q=1">')}`);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => (window as any).__xss_q)).toBeUndefined();
      expect(await page.locator('img[src="x"]').count()).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test("I7 XSS almacenado en descripción de RAT: no ejecuta en el detalle", async ({ browser }) => {
    const sup = await sesionDe("SUPERADMIN");
    const lista = await req("GET", "/api/v1/rat", { cookie: sup });
    let rat = lista.json?.[0] ?? lista.json?.items?.[0];
    if (!rat) {
      // Base de pruebas vacía: se crea un RAT con el mismo juego de datos válido que tests/api.integration.test.ts.
      const alta = await req("POST", "/api/v1/rat", { cookie: sup, body: JUEGO_RAT_VALIDO });
      expect(alta.status, "alta de RAT de prueba").toBe(201);
      rat = alta.json;
    }
    const id = rat.tratamiento_id ?? rat.id;
    const carga = `<img src=x onerror="window.__xss_rat=1">RAT-XSS-${ufecha}`;
    const put = await req("PUT", `/api/v1/rat/${id}`, { cookie: sup, body: { descripcion: carga } });
    expect(put.status, "edición con carga XSS").toBe(200);
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      await page.goto(`/panel/rat/${id}`);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => (window as any).__xss_rat)).toBeUndefined();
      expect(await page.locator('img[src="x"]').count()).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test("I8 XSS en justificativo ARCO+: no ejecuta (requiere solicitud existente)", async ({ browser }) => {
    const solicitud = "SOL-E2E-PROC-1"; // datos-arco.sql: en EN_PROCESO
    const sup = await sesionDe("SUPERADMIN"); // cambia el estado aunque no sea el responsable
    await req("PATCH", `/api/v1/arco/${solicitud}/estado`, { cookie: sup, body: { a: "EN_PROCESO" } });
    const carga = `<img src=x onerror="window.__xss_arco=1">JUST-${ufecha}`;
    const r = await req("PATCH", `/api/v1/arco/${solicitud}/estado`, { cookie: sup, body: { a: "RESPONDIDA", justificativo: carga } });
    expect(r.status, "justificativo con HTML").toBe(200);
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      await page.goto(`/panel/arco/${solicitud}`);
      await page.waitForTimeout(1500);
      expect(await page.evaluate(() => (window as any).__xss_arco)).toBeUndefined();
      expect(await page.locator('img[src="x"]').count()).toBe(0);
    } finally {
      await ctx.close();
    }
  });

  test("I9 cabeceras de seguridad en respuestas HTML (CSP, anti-clickjacking, nosniff, X-Powered-By)", async () => {
    const r = await req("GET", "/login");
    expect(r.status).toBe(200);
    console.log("[I9] cabeceras relevantes:", JSON.stringify({
      csp: r.headers["content-security-policy"] ?? null,
      xfo: r.headers["x-frame-options"] ?? null,
      nosniff: r.headers["x-content-type-options"] ?? null,
      referrer: r.headers["referrer-policy"] ?? null,
      xPoweredBy: r.headers["x-powered-by"] ?? null,
    }));
    expect(r.headers["x-powered-by"], "X-Powered-By expuesto").toBeUndefined();
    expect(r.headers["content-security-policy"] ?? r.headers["content-security-policy-report-only"], "CSP ausente").toBeDefined();
    expect(r.headers["x-frame-options"] ?? r.headers["content-security-policy"] ?? "", "anti-clickjacking ausente").toMatch(/DENY|SAMEORIGIN|frame-ancestors/i);
    expect(r.headers["x-content-type-options"], "nosniff ausente").toBe("nosniff");
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("4. CSRF", () => {
  test("C1 PATCH con Origin ajeno y cookie de sesión: debe rechazarse o no tener efecto", async () => {
    const cookie = await sesionDe("CAMBIOROL");
    const r = await req("PATCH", `/api/v1/usuarios/${ID.CAMBIOROL}`, {
      cookie: await sesionDe("SUPERADMIN"),
      headers: { origin: "https://atacante.example" },
      body: { telefono: "+56 9 1234 5678" },
    });
    expect(r.status, "Origin ajeno aceptado con cookie").toBe(403);
    expect((await req("GET", "/api/v1/catalogos", { cookie })).status).toBe(200);
  });

  test("C2 logout desde otro sitio no cierra la sesión (CSP form-action 'self', SameSite=Lax y Origin)", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      const cookie = (await ctx.cookies()).find((c) => c.name === "rat_session");
      const cookieHeader = `rat_session=${cookie!.value}`;

      // (a) Envío cross-site desde una página ajena. El navegador puede bloquearlo por la CSP form-action 'self'
      // (en ese caso no llega ninguna petición) o enviarlo sin cookie (SameSite=Lax). Ambos casos son válidos.
      const otro = await ctx.newPage();
      const consola: string[] = [];
      otro.on("console", (m) => consola.push(m.text()));
      await otro.goto(`${BASE.replace("localhost", "127.0.0.1")}/login`);
      const peticion = otro.waitForRequest((q) => q.url().includes("/api/v1/auth/logout"), { timeout: 3_000 }).catch(() => null);
      await otro
        .evaluate((accion) => {
          const f = document.createElement("form");
          f.method = "POST";
          f.action = accion;
          document.body.appendChild(f);
          f.submit();
        }, `${BASE}/api/v1/auth/logout`)
        .catch(() => undefined); // si el envío se completa, la navegación destruye el contexto de evaluate
      const enviada = await peticion;
      await otro.waitForTimeout(500);
      const bloqueadoPorCsp = consola.some((t) => /form-action|Content Security Policy/i.test(t));
      console.log(`[C2] petición llegó al servidor: ${enviada !== null}; bloqueo CSP reportado: ${bloqueadoPorCsp}`);
      if (enviada) expect(enviada.headers().cookie ?? "", "cookie enviada en POST cross-site").not.toContain("rat_session");
      expect((await req("GET", "/api/v1/catalogos", { cookie: cookieHeader })).status, "sesión tras intento cross-site").toBe(200);

      // (b) Defensa real del servidor: petición directa con Origin ajena y la cookie válida -> 403, sesión intacta.
      const ajena = await req("POST", "/api/v1/auth/logout", { cookie: cookieHeader, headers: { origin: "https://atacante.example" } });
      expect(ajena.status, "logout con Origin ajena").toBe(403);
      expect((await req("GET", "/api/v1/catalogos", { cookie: cookieHeader })).status, "sesión tras logout con Origin ajena").toBe(200);
    } finally {
      await ctx.close();
    }
  });

  test("C3 control: el mismo POST desde el propio origen sí envía la cookie (la prueba C2 es válida)", async ({ browser }) => {
    const ctx = await browser.newContext({ baseURL: BASE, locale: "es-CL" });
    const page = await ctx.newPage();
    try {
      await loginUI(page, "SUPERADMIN");
      const cookie = (await ctx.cookies()).find((c) => c.name === "rat_session");
      const cookieHeader = `rat_session=${cookie!.value}`;
      const status = await page.evaluate(async () => (await fetch("/api/v1/auth/logout", { method: "POST", credentials: "include" })).status);
      expect(status).toBe(200);
      expect((await req("GET", "/api/v1/catalogos", { cookie: cookieHeader })).status, "tras logout propio").toBe(401);
    } finally {
      await ctx.close();
    }
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("5. ENTRADA Y DoS", () => {
  const grande = `{"x":"${"a".repeat(70 * 1024)}"}`;

  test("D1 cuerpos > 64 KB -> 413 en todas las rutas con body", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const op = await sesionDe("OPERATIVO");
    const casos: { nombre: string; m: string; p: string; cookie?: string }[] = [
      { nombre: "POST /usuarios", m: "POST", p: "/api/v1/usuarios", cookie: sup },
      { nombre: "PATCH /usuarios/[id]", m: "PATCH", p: `/api/v1/usuarios/${NO_EXISTE_USR}`, cookie: sup },
      { nombre: "POST /rat", m: "POST", p: "/api/v1/rat", cookie: sup },
      { nombre: "PUT /rat/[id]", m: "PUT", p: `/api/v1/rat/${NO_EXISTE_RAT}`, cookie: sup },
      { nombre: "PATCH /rat/[id]/estado", m: "PATCH", p: `/api/v1/rat/${NO_EXISTE_RAT}/estado`, cookie: sup },
      { nombre: "POST /rat/[id]/base-licitud", m: "POST", p: `/api/v1/rat/${NO_EXISTE_RAT}/base-licitud`, cookie: sup },
      { nombre: "POST /arco (público)", m: "POST", p: "/api/v1/arco" },
      { nombre: "PATCH /arco/[id]/estado", m: "PATCH", p: `/api/v1/arco/${NO_EXISTE_ARCO}/estado`, cookie: op },
      { nombre: "POST /auth/login", m: "POST", p: "/api/v1/auth/login" },
    ];
    const fallos: string[] = [];
    for (const c of casos) {
      let estado: number | string;
      try {
        estado = (await req(c.m, c.p, { cookie: c.cookie, raw: grande })).status;
      } catch (e) {
        estado = `error de conexión (${(e as Error).message.slice(0, 60)})`;
      }
      if (estado !== 413) fallos.push(`${c.nombre} -> ${estado}`);
    }
    expect(fallos).toEqual([]);
  });

  test("D2 JSON malformado o no objeto -> 400 sin detalle interno", async () => {
    const sup = await sesionDe("SUPERADMIN");
    for (const raw of ['{"email":', "[1,2]", "no-json", ""]) {
      const r = await req("POST", "/api/v1/auth/login", { raw });
      expect(r.status, `raw=${raw}`).toBe(400);
      expect(r.text).not.toMatch(FILTRAR_PATRON_SECRETO);
    }
    const u = await req("POST", "/api/v1/usuarios", { cookie: sup, raw: "{bad" });
    expect(u.status).toBe(400);
    expect(u.json?.error).toBe("JSON inválido");
  });

  test("D3 tipos incorrectos -> 422 (no 500)", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const casos: [string, string, unknown][] = [
      ["POST", "/api/v1/auth/login", { email: 123, password: 5 }],
      ["POST", "/api/v1/auth/login", { email: ["a"], password: { x: 1 } }],
      ["PATCH", `/api/v1/usuarios/${NO_EXISTE_USR}`, { activo: "si" }],
      ["PATCH", `/api/v1/usuarios/${NO_EXISTE_USR}`, { telefono: { a: 1 } }],
      ["POST", `/api/v1/rat/${NO_EXISTE_RAT}/estado`, { a: 123 }],
      ["PATCH", `/api/v1/rat/${NO_EXISTE_RAT}/estado`, { a: 123 }],
    ];
    const fallos: string[] = [];
    for (const [m, p, body] of casos) {
      const r = await req(m === "POST" && p.endsWith("/estado") ? "PATCH" : m, p, { cookie: p.includes("auth/") ? undefined : sup, body });
      if (r.status !== 422 && r.status !== 404) fallos.push(`${m} ${p} ${JSON.stringify(body)} -> ${r.status}`);
      if (r.status >= 500) fallos.push(`500 en ${p}`);
    }
    expect(fallos).toEqual([]);
  });

  test("D4 paginación: page/pageSize fuera de rango -> 422; valores enormes no provocan 500", async () => {
    const sup = await sesionDe("SUPERADMIN");
    for (const qs of ["page=-1", "page=0", "pageSize=0", "pageSize=101", "pageSize=1e2", "page=abc"]) {
      const r = await req("GET", `/api/v1/auditoria?${qs}`, { cookie: sup });
      expect(r.status, qs).toBe(422);
    }
    const enorme = await req("GET", "/api/v1/auditoria?page=99999999999999999999", { cookie: sup });
    expect(enorme.status, "page enorme").toBeLessThan(500);
    expect(enorme.text).not.toMatch(FILTRAR_PATRON_SECRETO);
    const ok = await req("GET", "/api/v1/auditoria?page=2&pageSize=100", { cookie: sup });
    expect(ok.status).toBe(200);
  });

  test("D5 fechas inválidas en auditoría -> 422", async () => {
    const sup = await sesionDe("SUPERADMIN");
    for (const qs of ["desde=2026-02-31", "hasta=2026-13-01", "desde=2026-02-30T00:00:00Z", "desde=abc", "desde=2026-11-01&hasta=2026-10-01"]) {
      const r = await req("GET", `/api/v1/auditoria?${qs}`, { cookie: sup });
      expect(r.status, qs).toBe(422);
    }
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("6. INFORMACIÓN SENSIBLE", () => {
  test("S1 errores sin stack, nombres de tabla ni columnas de Prisma", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const respuestas = [
      await req("POST", "/api/v1/auth/login", { raw: '{"email":' }),
      await req("GET", "/api/v1/usuarios/' OR 1=1 --", { cookie: sup }),
      await req("GET", "/api/v1/auditoria?page=99999999999999999999", { cookie: sup }),
      await req("POST", "/api/v1/usuarios", { cookie: sup, body: { tipo_rol: "X" } }),
      await req("GET", "/api/v1/rat/%00", { cookie: sup }),
    ];
    const fallos = respuestas.filter((r) => FILTRAR_PATRON_SECRETO.test(r.text)).map((r) => `${r.status}: ${r.text.slice(0, 120)}`);
    expect(fallos).toEqual([]);
    expect(respuestas.filter((r) => r.status >= 500).length, "respuestas 500").toBe(0);
  });

  test("S2 respuestas de usuarios sin password_hash ni version_sesion", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const lista = await req("GET", "/api/v1/usuarios", { cookie: sup });
    const uno = await req("GET", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup });
    for (const r of [lista, uno]) {
      expect(r.text).not.toMatch(/password_hash|\$2[aby]\$|version_sesion/);
    }
  });

  test("S3 la auditoría no contiene contraseñas ni tokens tras login", async () => {
    const pwd = password();
    const sup = await sesionDe("SUPERADMIN");
    const tk = tokenDe(sup);
    const r = await login(correo("SUPERADMIN"));
    expect(r.status).toBe(200);
    const aud = await req("GET", "/api/v1/auditoria?pageSize=100", { cookie: sup });
    expect(aud.status).toBe(200);
    expect(aud.text).not.toContain(pwd);
    expect(aud.text).not.toContain(tk);
    expect(aud.text).not.toMatch(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/);
  });

  test("S4 las respuestas de login no devuelven el hash ni el token en el cuerpo", async () => {
    const r = await login(correo("SUPERADMIN"));
    expect(r.text).not.toMatch(/password|\$2[aby]\$|eyJ/);
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("7. LÍMITE DE INTENTOS (conocido)", () => {
  test.fixme("R1 [conocido] 30 intentos fallidos seguidos: se espera bloqueo o retardo", { annotation: { type: "fixme", description: "Pendiente: decisión de rate limit de login" } }, async () => {
    // Cuenta desechable: 30 fallos seguidos bloquearían cualquier cuenta compartida.
    const correoObj = (await crearCuentaDesechable("OPERATIVO", "r1-fuerza")).correo;
    const estados: number[] = [];
    const t0 = Date.now();
    for (let i = 0; i < 30; i++) estados.push((await login(correoObj, "ClaveErronea-2026")).status);
    const seg = (Date.now() - t0) / 1000;
    console.log(`[R1] 30 intentos en ${seg.toFixed(1)} s; estados distintos: ${[...new Set(estados)].join(",")}`);
    // Tras la ráfaga, la contraseña correcta sigue entrando: no hay bloqueo de cuenta.
    const buena = await login(correoObj);
    console.log(`[R1] login correcto tras la ráfaga: ${buena.status}`);
    expect(estados).toContain(429);
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("8. LÓGICA DE NEGOCIO", () => {
  test("L1 un SUPERADMIN no puede desactivarse a sí mismo", async () => {
    const sup = await sesionDe("SUPERADMIN");
    const r = await req("PATCH", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup, body: { activo: false } });
    expect(r.status).toBe(422);
    expect((await req("GET", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup })).json?.activo).toBe(true);
  });

  test("L2 no queda sin SUPERADMIN activo (solo hay uno por API: caso no reproducible del todo)", async () => {
    // Con un único SUPERADMIN, la autoprotección de L1 ya impide el estado sin superadmin.
    // Crear un segundo SUPERADMIN exige la BD (ROLES_ASIGNABLES no lo permite): no se prueba más aquí.
    const sup = await sesionDe("SUPERADMIN");
    const r = await req("PATCH", `/api/v1/usuarios/${ID.SUPERADMIN}`, { cookie: sup, body: { activo: false, tipo_rol: "OPERATIVO" } });
    expect(r.status).not.toBe(200);
  });

  test("L3 solicitud ARCO con responsable: otro operativo no cambia su estado, el responsable sí", async () => {
    const solicitud = "SOL-E2E-TOMADA"; // datos-arco.sql: RECIBIDA y sin responsable al inicio
    const sup = await sesionDe("SUPERADMIN");
    const op = await sesionDe("OPERATIVO");
    const otro = await sesionDe("GESTIONADO");
    const asigna = await req("PATCH", `/api/v1/arco/${solicitud}/responsable`, { cookie: sup, body: { responsable_id: ID.OPERATIVO } });
    expect(asigna.status, "asignar responsable").toBe(200);
    const cambio = await req("PATCH", `/api/v1/arco/${solicitud}/estado`, { cookie: otro, body: { a: "EN_PROCESO" } });
    expect(cambio.status, "cambio por tercero").toBe(409);
    const propio = await req("PATCH", `/api/v1/arco/${solicitud}/estado`, { cookie: op, body: { a: "EN_PROCESO" } });
    expect(propio.status, "cambio por el responsable").toBe(200);
    await req("PATCH", `/api/v1/arco/${solicitud}/responsable`, { cookie: sup, body: { responsable_id: null } });
  });

  test("L4 cuenta desactivada del responsable: la solicitud queda sin responsable y el DPO puede reasignarla (regresión de H)", async () => {
    const solicitud = "SOL-E2E-DESACT"; // datos-arco.sql: EN_PROCESO y sin responsable al inicio
    const sup = await sesionDe("SUPERADMIN");
    // Cuenta auxiliar propia: no se usa REVOCABLE, que permisos.spec desactiva.
    const titular = await crearCuentaDesechable("OPERATIVO", "l4-titular");
    const asigna = await req("PATCH", `/api/v1/arco/${solicitud}/responsable`, { cookie: sup, body: { responsable_id: titular.id } });
    expect(asigna.status, "asignar al titular auxiliar").toBe(200);
    const desactiva = await req("PATCH", `/api/v1/usuarios/${titular.id}`, { cookie: sup, body: { activo: false } });
    expect(desactiva.status, "desactivar titular auxiliar").toBe(200);
    // Al desactivarlo, la solicitud queda sin responsable y el DPO puede asignar a otro operativo.
    const estado = await req("GET", `/api/v1/arco/${solicitud}/activo`, { cookie: sup });
    expect(estado.json, "sin responsable tras desactivar").toMatchObject({ responsable_id: null });
    const reasigna = await req("PATCH", `/api/v1/arco/${solicitud}/responsable`, { cookie: sup, body: { responsable_id: ID.OPERATIVO } });
    expect(reasigna.status, "reasignar tras desactivar al anterior").toBe(200);
    await req("PATCH", `/api/v1/arco/${solicitud}/responsable`, { cookie: sup, body: { responsable_id: null } });
  });
});

// ---------------------------------------------------------------------------------------------
test.describe("9. REGISTRO DE AUDITORÍA DE ACCESOS", () => {
  test("T1 el acceso denegado se registra en auditoría", async () => {
    const op = await sesionDe("OPERATIVO");
    await req("GET", "/api/v1/usuarios", { cookie: op });
    const sup = await sesionDe("SUPERADMIN");
    const aud = await req("GET", "/api/v1/auditoria?accion=ACCESO_DENEGADO&pageSize=5", { cookie: sup });
    expect(aud.status).toBe(200);
    expect(aud.json.items.length).toBeGreaterThan(0);
  });
});

