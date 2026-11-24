import { describe, expect, it } from "vitest";
import { digitoVerificador } from "@/modules/arco/rut";
import {
  DESCRIPCION_MAX,
  LIMITE_ENVIOS,
  MENSAJE_ENVIO_GENERICO,
  VALORES_INICIALES,
  aPayload,
  envioPermitido,
  formatearFechaLimite,
  guardarEnvios,
  interpretarRespuesta,
  leerEnvios,
  registrarEnvio,
  validarFormulario,
  type ValoresFormulario,
} from "./validacion-cliente";

const VALIDO: ValoresFormulario = {
  soli_tipo: "Acceso",
  rut: "12.345.678-5",
  nombre_completo: "Ana Pérez",
  correo_titular: "ana@example.cl",
  descripcion: "Quiero saber qué datos tienen de mí.",
  politica_aceptada: true,
};

describe("validarFormulario (mismas reglas que el servidor)", () => {
  it("un formulario completo y válido no tiene errores", () => {
    expect(validarFormulario(VALIDO)).toEqual({});
  });

  it("todo vacío marca los seis campos obligatorios", () => {
    const errores = validarFormulario(VALORES_INICIALES);
    expect(Object.keys(errores).sort()).toEqual(
      ["correo_titular", "descripcion", "nombre_completo", "politica_aceptada", "rut", "soli_tipo"].sort(),
    );
  });

  it("rechaza un RUT con dígito verificador incorrecto", () => {
    expect(validarFormulario({ ...VALIDO, rut: "12.345.678-9" })).toHaveProperty("rut");
  });

  it("acepta el RUT con o sin puntos, y con dígito verificador K", () => {
    // Cuerpo cuyo dígito verificador es K, calculado con el mismo algoritmo del módulo RUT.
    let cuerpoK = 0;
    for (let n = 1_000_000; cuerpoK === 0; n++) if (digitoVerificador(String(n)) === "K") cuerpoK = n;
    expect(validarFormulario({ ...VALIDO, rut: "12345678-5" })).toEqual({});
    expect(validarFormulario({ ...VALIDO, rut: `${cuerpoK}-K` })).toEqual({});
    expect(validarFormulario({ ...VALIDO, rut: `${cuerpoK}-k` })).toEqual({});
  });

  it("exige nombre y apellido", () => {
    expect(validarFormulario({ ...VALIDO, nombre_completo: "Ana" })).toHaveProperty("nombre_completo");
  });

  it("valida el formato del correo", () => {
    expect(validarFormulario({ ...VALIDO, correo_titular: "ana@ejemplo" })).toHaveProperty("correo_titular");
  });

  it("solo acepta un tipo de solicitud de la lista", () => {
    expect(validarFormulario({ ...VALIDO, soli_tipo: "Otro" })).toHaveProperty("soli_tipo");
  });

  it("la descripción usa el máximo del servidor y cuenta sin espacios sobrantes", () => {
    expect(validarFormulario({ ...VALIDO, descripcion: "a".repeat(DESCRIPCION_MAX) })).toEqual({});
    expect(validarFormulario({ ...VALIDO, descripcion: "a".repeat(DESCRIPCION_MAX + 1) })).toHaveProperty("descripcion");
    expect(validarFormulario({ ...VALIDO, descripcion: "   " })).toHaveProperty("descripcion");
  });

  it("exige aceptar la política de privacidad", () => {
    expect(validarFormulario({ ...VALIDO, politica_aceptada: false })).toHaveProperty("politica_aceptada");
  });
});

describe("aPayload", () => {
  it("recorta los textos y conserva el tipo y la aceptación", () => {
    expect(
      aPayload({ ...VALIDO, rut: "  12.345.678-5 ", nombre_completo: " Ana Pérez ", correo_titular: " ana@example.cl ", descripcion: " hola " }),
    ).toEqual({
      rut: "12.345.678-5",
      nombre_completo: "Ana Pérez",
      correo_titular: "ana@example.cl",
      soli_tipo: "Acceso",
      descripcion: "hola",
      politica_aceptada: true,
    });
  });
});

describe("límite de envíos por navegador", () => {
  const HORA = LIMITE_ENVIOS.ventanaMs;
  const t0 = 1_800_000_000_000;

  it("permite enviar mientras no se alcance el máximo en la ventana", () => {
    let marcas: number[] = [];
    for (let i = 0; i < LIMITE_ENVIOS.maximo; i++) {
      expect(envioPermitido(marcas, t0 + i)).toBe(true);
      marcas = registrarEnvio(marcas, t0 + i);
    }
    expect(envioPermitido(marcas, t0 + LIMITE_ENVIOS.maximo)).toBe(false);
  });

  it("vuelve a permitir cuando los envíos salen de la ventana", () => {
    const marcas = [t0, t0 + 1, t0 + 2];
    expect(envioPermitido(marcas, t0 + HORA - 1)).toBe(false);
    expect(envioPermitido(marcas, t0 + HORA)).toBe(true);
  });

  it("registrarEnvio descarta marcas vencidas y añade la nueva", () => {
    expect(registrarEnvio([t0, t0 + HORA + 5], t0 + HORA + 10)).toEqual([t0 + HORA + 5, t0 + HORA + 10]);
  });

  it("leerEnvios ignora contenido no válido y tolera almacenamiento ausente o roto", () => {
    const almacen = (valor: string | null) => ({
      getItem: () => valor,
      setItem: () => undefined,
    });
    expect(leerEnvios(undefined)).toEqual([]);
    expect(leerEnvios(almacen(null))).toEqual([]);
    expect(leerEnvios(almacen("no-json{"))).toEqual([]);
    expect(leerEnvios(almacen('{"a":1}'))).toEqual([]);
    expect(leerEnvios(almacen('[1,"x",2]'))).toEqual([1, 2]);
  });

  it("guardarEnvios escribe JSON y no lanza si el almacenamiento falla", () => {
    const escrito: string[] = [];
    guardarEnvios({ getItem: () => null, setItem: (_k, v) => void escrito.push(v) }, [1, 2]);
    expect(escrito).toEqual(["[1,2]"]);
    expect(() =>
      guardarEnvios({ getItem: () => null, setItem: () => { throw new Error("cuota"); } }, [1]),
    ).not.toThrow();
  });
});

describe("interpretarRespuesta", () => {
  it("201 con número de caso es una solicitud creada", () => {
    expect(
      interpretarRespuesta(201, { numero_caso: "ARCO-2026-ABC123", fecha_hora_limite: "2026-12-23T12:00:00.000Z" }),
    ).toEqual({ tipo: "creada", numeroCaso: "ARCO-2026-ABC123", fechaLimite: "2026-12-23T12:00:00.000Z" });
  });

  it("422 con errors se muestra por campo", () => {
    expect(interpretarRespuesta(422, { error: "Datos no válidos", errors: { rut: "RUT no válido" } })).toEqual({
      tipo: "campos",
      errores: { rut: "RUT no válido" },
    });
  });

  it("422 sin errors (NO_VERIFICADO) muestra el mensaje genérico del servidor", () => {
    const msg = "No fue posible verificar los datos ingresados. Revísalos e inténtalo nuevamente.";
    expect(interpretarRespuesta(422, { error: msg })).toEqual({ tipo: "general", mensaje: msg });
  });

  it("5xx oculta el detalle y muestra el genérico", () => {
    expect(interpretarRespuesta(500, { error: "Error interno" })).toEqual({ tipo: "general", mensaje: MENSAJE_ENVIO_GENERICO });
  });

  it("red caída (status 0) usa el mensaje que trae enviarJson", () => {
    expect(interpretarRespuesta(0, { error: "Sin conexión. Inténtalo de nuevo." })).toEqual({
      tipo: "general",
      mensaje: "Sin conexión. Inténtalo de nuevo.",
    });
  });

  it("body que no es JSON o 201 sin número de caso cae al genérico", () => {
    expect(interpretarRespuesta(201, null)).toEqual({ tipo: "general", mensaje: MENSAJE_ENVIO_GENERICO });
    expect(interpretarRespuesta(502, null)).toEqual({ tipo: "general", mensaje: MENSAJE_ENVIO_GENERICO });
  });
});

describe("formatearFechaLimite", () => {
  it("formatea una fecha ISO válida y rechaza una inválida", () => {
    expect(formatearFechaLimite("2026-12-23T12:00:00.000Z")).toContain("2026");
    expect(formatearFechaLimite("no-es-fecha")).toBeNull();
  });
});
