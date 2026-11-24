// Lógica pura del formulario público ARCO+ (HU-06). Sin React ni Prisma: se prueba con vitest.
//
// La validación reutiliza validarSolicitud (módulo ARCO), la misma función que usa el servidor: cliente y
// servidor no pueden divergir. Solo se añade lo que es de presentación: límite de envíos del navegador y
// interpretación de la respuesta del API para mostrar mensajes.

import { validarSolicitud, type EntradaSolicitud } from "@/modules/arco/validacion";

export type ValoresFormulario = {
  soli_tipo: string;
  rut: string;
  nombre_completo: string;
  correo_titular: string;
  descripcion: string;
  politica_aceptada: boolean;
};

export const VALORES_INICIALES: ValoresFormulario = {
  soli_tipo: "",
  rut: "",
  nombre_completo: "",
  correo_titular: "",
  descripcion: "",
  politica_aceptada: false,
};

// Mismo máximo que el servidor (validacion.ts). El servidor no define mínimo: no se inventa uno aquí.
export const DESCRIPCION_MAX = 5000;

// Devuelve { campo: mensaje } con las claves del API (rut, nombre_completo, ...). Vacío = válido.
export function validarFormulario(valores: ValoresFormulario): Record<string, string> {
  return validarSolicitud(valores as EntradaSolicitud);
}

export type PayloadSolicitud = {
  rut: string;
  nombre_completo: string;
  correo_titular: string;
  soli_tipo: string;
  descripcion: string;
  politica_aceptada: boolean;
};

// Lo que se envía al API: texto sin espacios sobrantes (el servidor también recorta).
export function aPayload(valores: ValoresFormulario): PayloadSolicitud {
  return {
    rut: valores.rut.trim(),
    nombre_completo: valores.nombre_completo.trim(),
    correo_titular: valores.correo_titular.trim(),
    soli_tipo: valores.soli_tipo,
    descripcion: valores.descripcion.trim(),
    politica_aceptada: valores.politica_aceptada,
  };
}

// Límite básico de envíos POR NAVEGADOR (criterio 12). Es un freno de UX y de doble envío, NO un control
// de seguridad: quien no use este navegador lo evita. El límite real debe ser del servidor (ver el informe).
// Cada petición que llega al API cuenta, también las que responden NO_VERIFICADO: así no se puede sondear
// combinaciones de RUT y nombre sin consumir el límite.
export const LIMITE_ENVIOS = { maximo: 3, ventanaMs: 60 * 60 * 1000 } as const;

export const CLAVE_ENVIOS = "arco-envios-recientes";

export function envioPermitido(marcas: readonly number[], ahora: number): boolean {
  return marcas.filter((m) => ahora - m < LIMITE_ENVIOS.ventanaMs).length < LIMITE_ENVIOS.maximo;
}

export function registrarEnvio(marcas: readonly number[], ahora: number): number[] {
  return [...marcas.filter((m) => ahora - m < LIMITE_ENVIOS.ventanaMs), ahora];
}

type AlmacenLocal = Pick<Storage, "getItem" | "setItem">;

// Solo marcas de tiempo numéricas: cualquier otro contenido de localStorage se ignora.
export function leerEnvios(almacen: AlmacenLocal | undefined): number[] {
  try {
    const bruto = almacen?.getItem(CLAVE_ENVIOS);
    const valor: unknown = bruto ? JSON.parse(bruto) : [];
    return Array.isArray(valor) ? valor.filter((n): n is number => typeof n === "number" && Number.isFinite(n)) : [];
  } catch {
    return [];
  }
}

export function guardarEnvios(almacen: AlmacenLocal | undefined, marcas: readonly number[]): void {
  try {
    almacen?.setItem(CLAVE_ENVIOS, JSON.stringify(marcas));
  } catch {
    // Almacenamiento no disponible (modo privado, cuota): el límite queda solo en memoria de la página.
  }
}

export const MENSAJE_ENVIO_GENERICO = "No pudimos enviar tu solicitud. Inténtalo de nuevo en unos minutos.";
export const MENSAJE_LIMITE_ENVIOS =
  "Has enviado varias solicitudes desde este navegador en la última hora. Inténtalo más tarde.";

export type ResultadoEnvio =
  | { tipo: "creada"; numeroCaso: string; fechaLimite: string }
  | { tipo: "campos"; errores: Record<string, string> }
  | { tipo: "general"; mensaje: string };

// Traduce la respuesta del POST /api/v1/arco (ver app/api/v1/arco/route.ts y src/lib/api.ts).
//  - 201 { numero_caso, fecha_hora_limite }: solicitud creada.
//  - 422 { errors }: validación por campo.
//  - 422 { error } sin errors: NO_VERIFICADO. El mensaje es genérico y no dice qué dato falló; se muestra tal cual.
//  - Otros (red, 5xx, body no JSON): mensaje genérico.
export function interpretarRespuesta(status: number, data: unknown): ResultadoEnvio {
  const cuerpo = data && typeof data === "object" ? (data as Record<string, unknown>) : {};

  if (status === 201 && typeof cuerpo.numero_caso === "string") {
    return {
      tipo: "creada",
      numeroCaso: cuerpo.numero_caso,
      fechaLimite: typeof cuerpo.fecha_hora_limite === "string" ? cuerpo.fecha_hora_limite : "",
    };
  }

  if (status === 422) {
    const errores = cuerpo.errors;
    if (errores && typeof errores === "object" && Object.keys(errores).length > 0) {
      return { tipo: "campos", errores: errores as Record<string, string> };
    }
    return { tipo: "general", mensaje: typeof cuerpo.error === "string" ? cuerpo.error : MENSAJE_ENVIO_GENERICO };
  }

  // 0 = red caída (enviarJson trae su propio mensaje); 4xx distintos de 422 traen un error legible.
  // 5xx: se oculta el detalle interno y se muestra el genérico.
  const mensajeApi = typeof cuerpo.error === "string" ? cuerpo.error : null;
  if (mensajeApi && (status === 0 || (status >= 400 && status < 500))) return { tipo: "general", mensaje: mensajeApi };
  return { tipo: "general", mensaje: MENSAJE_ENVIO_GENERICO };
}

// Fecha límite para el titular, en hora de Chile. Devuelve null si la fecha no es válida.
export function formatearFechaLimite(iso: string): string | null {
  const fecha = new Date(iso);
  if (Number.isNaN(fecha.getTime())) return null;
  return fecha.toLocaleDateString("es-CL", { day: "numeric", month: "long", year: "numeric", timeZone: "America/Santiago" });
}
