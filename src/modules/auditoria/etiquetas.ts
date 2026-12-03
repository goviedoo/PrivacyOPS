// Texto legible de una acción de auditoría (HU-34). La BD guarda un código y, a veces, un detalle:
// "INICIO_SESION", "TOMAR SOL-1", "ESTADO SOL-1 RECIBIDA -> EN_PROCESO: motivo", "EDITAR RAT-004: campo, campo".
// Solo presentación: el código original se sigue mostrando, porque el filtro "Acción (empieza por)" lo usa.
// Agrupados por el módulo que los escribe: las filas antiguas sin entidad se reconocen por su código (historial del
// RAT, valores ocultos de cuentas), así que esta tabla es la fuente única de los códigos de cada módulo.
const NOMBRES_POR_MODULO = {
  sesion: {
    INICIO_SESION: "Inicio de sesión",
    CIERRE_SESION: "Cierre de sesión",
    LOGIN_FALLIDO: "Inicio de sesión fallido",
    LOGIN_BLOQUEADO: "Cuenta bloqueada por intentos fallidos",
    ACCESO_DENEGADO: "Acceso denegado",
  },
  // Acciones de cuentas: todas guardan valores (nombre, correo, teléfono, rol).
  cuentas: {
    CREAR_USUARIO: "Usuario creado",
    ACTUALIZAR_USUARIO: "Datos de usuario actualizados",
    CAMBIAR_ROL: "Rol cambiado",
    ACTIVAR_USUARIO: "Cuenta activada",
    DESACTIVAR_USUARIO: "Cuenta desactivada",
  },
  arco: {
    TOMAR: "Solicitud ARCO+ tomada",
    LIBERAR: "Solicitud ARCO+ liberada",
    ASIGNAR_RESPONSABLE: "Responsable ARCO+ asignado",
    QUITAR_RESPONSABLE: "Responsable ARCO+ quitado",
    ESTADO: "Cambio de estado ARCO+",
  },
  rat: {
    CREAR: "RAT creado",
    EDITAR: "RAT editado",
    CAMBIAR_ESTADO: "Cambio de estado RAT",
    CONFIRMAR_BASE: "Base de licitud confirmada",
    REABRIR_BASE: "Base de licitud reabierta",
    IMPORT_RAT: "RAT importado",
    REGISTRAR_EVIDENCIA: "Evidencia de consentimiento registrada",
  },
} satisfies Record<string, Record<string, string>>;

const NOMBRES: Record<string, string> = Object.assign({}, ...Object.values(NOMBRES_POR_MODULO));

// Códigos de acción de cada módulo (p. ej. CODIGOS_POR_MODULO.rat: CREAR, EDITAR, CAMBIAR_ESTADO…).
export const CODIGOS_POR_MODULO: Record<keyof typeof NOMBRES_POR_MODULO, readonly string[]> = {
  sesion: Object.keys(NOMBRES_POR_MODULO.sesion),
  cuentas: Object.keys(NOMBRES_POR_MODULO.cuentas),
  arco: Object.keys(NOMBRES_POR_MODULO.arco),
  rat: Object.keys(NOMBRES_POR_MODULO.rat),
};

const DETALLE_DENEGADO: Record<string, string> = { consultar: "al consultar", gestionar: "al gestionar" };

export type AccionLegible = { codigo: string; nombre: string; detalle: string };

// etiquetasCampo (opcional): nombre de columna → etiqueta, para mostrar "EDITAR RAT-004: proceso, sistemas" como
// "RAT-004: Proceso, Sistemas, aplicaciones y soportes". Un campo sin etiqueta se muestra tal cual.
export function describirAccion(accion: string, etiquetasCampo?: Record<string, string>): AccionLegible {
  const texto = accion.trim();
  const espacio = texto.search(/\s/);
  const codigo = espacio === -1 ? texto : texto.slice(0, espacio);
  const resto = espacio === -1 ? "" : texto.slice(espacio).trim();
  const nombre = NOMBRES[codigo];
  if (!nombre) return { codigo, nombre: texto, detalle: "" };
  const legible = codigo === "EDITAR" && etiquetasCampo ? camposLegibles(resto, etiquetasCampo) : resto;
  const detalle = codigo === "ACCESO_DENEGADO" ? (DETALLE_DENEGADO[resto] ?? resto) : legible.replace(/\s->\s/g, " → ");
  return { codigo, nombre, detalle };
}

// "RAT-004: proceso, sistemas (Validado -> En revisión)": traduce la lista de campos y conserva id y estado.
function camposLegibles(resto: string, etiquetas: Record<string, string>): string {
  const m = /^(\S+):\s*(.*?)(\s\(.*\))?$/.exec(resto);
  if (!m) return resto;
  const [, id, lista, estado = ""] = m;
  const campos = lista.split(",").map((c) => c.trim()).filter(Boolean).map((c) => etiquetas[c] ?? c);
  return `${id}: ${campos.join(", ")}${estado}`;
}
