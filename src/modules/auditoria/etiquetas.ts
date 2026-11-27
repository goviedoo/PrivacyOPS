// Texto legible de una acción de auditoría (HU-34). La BD guarda un código y, a veces, un detalle:
// "INICIO_SESION", "TOMAR SOL-1", "ESTADO SOL-1 RECIBIDA -> EN_PROCESO: motivo", "EDITAR RAT-004: campo, campo".
// Solo presentación: el código original se sigue mostrando, porque el filtro "Acción (empieza por)" lo usa.
const NOMBRES: Record<string, string> = {
  INICIO_SESION: "Inicio de sesión",
  CIERRE_SESION: "Cierre de sesión",
  LOGIN_FALLIDO: "Inicio de sesión fallido",
  LOGIN_BLOQUEADO: "Cuenta bloqueada por intentos fallidos",
  ACCESO_DENEGADO: "Acceso denegado",
  CREAR_USUARIO: "Usuario creado",
  ACTUALIZAR_USUARIO: "Datos de usuario actualizados",
  CAMBIAR_ROL: "Rol cambiado",
  ACTIVAR_USUARIO: "Cuenta activada",
  DESACTIVAR_USUARIO: "Cuenta desactivada",
  TOMAR: "Solicitud ARCO+ tomada",
  LIBERAR: "Solicitud ARCO+ liberada",
  ASIGNAR_RESPONSABLE: "Responsable ARCO+ asignado",
  QUITAR_RESPONSABLE: "Responsable ARCO+ quitado",
  ESTADO: "Cambio de estado ARCO+",
  CREAR: "RAT creado",
  EDITAR: "RAT editado",
  CAMBIAR_ESTADO: "Cambio de estado RAT",
  CONFIRMAR_BASE: "Base de licitud confirmada",
  REABRIR_BASE: "Base de licitud reabierta",
  IMPORT_RAT: "RAT importado",
};

const DETALLE_DENEGADO: Record<string, string> = { consultar: "al consultar", gestionar: "al gestionar" };

export type AccionLegible = { codigo: string; nombre: string; detalle: string };

export function describirAccion(accion: string): AccionLegible {
  const texto = accion.trim();
  const espacio = texto.search(/\s/);
  const codigo = espacio === -1 ? texto : texto.slice(0, espacio);
  const resto = espacio === -1 ? "" : texto.slice(espacio).trim();
  const nombre = NOMBRES[codigo];
  if (!nombre) return { codigo, nombre: texto, detalle: "" };
  const detalle = codigo === "ACCESO_DENEGADO" ? (DETALLE_DENEGADO[resto] ?? resto) : resto.replace(/\s->\s/g, " → ");
  return { codigo, nombre, detalle };
}
