import { SOLI_TIPO } from "./dominios";
import { rutValido } from "./rut";

// Entrada del formulario ARCO (HU-02). Lo que llega del cliente sin normalizar.
export type EntradaSolicitud = {
  rut?: unknown;
  nombre_completo?: unknown;
  correo_titular?: unknown;
  soli_tipo?: unknown;
  descripcion?: unknown;
  politica_aceptada?: unknown;
};

const CORREO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const texto = (v: unknown) => (typeof v === "string" ? v.trim() : "");

// Devuelve { campo: mensaje }. Vacío = válida. No toca la BD: la unicidad del RUT la resuelve el servicio.
export function validarSolicitud(e: EntradaSolicitud): Record<string, string> {
  const errores: Record<string, string> = {};

  if (!rutValido(e.rut)) errores.rut = "RUT no válido";

  const nombre = texto(e.nombre_completo);
  if (!nombre) errores.nombre_completo = "Obligatorio";
  else if (nombre.length > 200) errores.nombre_completo = "Máximo 200 caracteres";
  else if (nombre.split(/\s+/).length < 2) errores.nombre_completo = "Ingresa nombre y apellido";

  const correo = texto(e.correo_titular);
  if (!correo) errores.correo_titular = "Obligatorio";
  else if (correo.length > 255 || !CORREO.test(correo)) errores.correo_titular = "Correo no válido";

  if (!(SOLI_TIPO as readonly string[]).includes(texto(e.soli_tipo))) errores.soli_tipo = "Selecciona un tipo de solicitud";

  const descripcion = texto(e.descripcion);
  if (!descripcion) errores.descripcion = "Obligatorio";
  else if (descripcion.length > 5000) errores.descripcion = "Máximo 5000 caracteres";

  if (e.politica_aceptada !== true) errores.politica_aceptada = "Debes aceptar la política de privacidad";

  return errores;
}
